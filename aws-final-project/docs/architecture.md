# Architecture: Todo List App on AWS

## Deployment environment

**Amazon ECS with AWS Fargate**, provisioned via CloudFormation (`infra/cloudformation.yaml`).

### Why ECS Fargate

| Option | Verdict |
|--------|---------|
| Elastic Beanstalk | Too abstracted; limited control over networking and container orchestration |
| Amazon ECS Fargate | Best fit — native Docker support, serverless compute, built-in ALB/CloudWatch integration, no EC2 management |
| Amazon EKS | Overkill for 2 containers; Kubernetes adds operational complexity without benefit at this scale |
| Amazon EC2 | Manual patching, scaling, and orchestration; higher operational burden |

ECS Fargate lets us deploy our existing Docker containers directly, auto-integrates with CloudWatch Logs, supports ALB health checks natively, and scales with zero infrastructure management.

## Architecture diagram

```mermaid
flowchart TB
    User[User Browser]

    subgraph VPC ["VPC 10.0.0.0/16"]
        subgraph Public ["Public Subnets (2 AZs)"]
            ALB[Application Load Balancer]
            NAT[NAT Gateway]
        end

        subgraph Private ["Private Subnets (2 AZs)"]
            FE[ECS Fargate: Frontend<br/>React + Nginx :80]
            BE[ECS Fargate: Backend<br/>FastAPI :8000]
            RDS[(RDS PostgreSQL<br/>db.t3.micro)]
        end
    end

    ECR[Amazon ECR<br/>todo-backend<br/>todo-frontend]
    CW[CloudWatch<br/>Logs & Alarms]
    SNS[SNS Topic<br/>Email alerts]
    ASG[ECS Auto Scaling<br/>CPU target tracking]
    Budget[AWS Budgets<br/>Cost Explorer]

    User -->|HTTP :80| ALB
    ALB -->|"/* → frontend"| FE
    ALB -->|"/api/* → backend"| BE
    BE --> RDS
    FE -.->|static content| User
    ECR -.->|pull images| FE
    ECR -.->|pull images| BE
    NAT -.->|outbound for private subnets| ECR
    BE --> CW
    FE --> CW
    ALB --> CW
    RDS --> CW
    CW -->|alarm actions| SNS
    ASG --> BE
    ASG --> FE
    Budget --> User
```

## Technology stack

| Layer | Technology | Justification |
|-------|-----------|---------------|
| Frontend | React 18, Vite, Nginx | Fast build, small bundle, Nginx serves static files efficiently |
| Backend | Python 3.12, FastAPI, asyncpg | Async performance, auto-generated API docs, Pydantic validation |
| Database | PostgreSQL 16 (RDS) | Relational data for todos, RDS handles backups/patching, free tier eligible |
| Containers | Docker → ECR → ECS Fargate | No server management, pay-per-use, native AWS integration |
| IaC | CloudFormation | Reproducible infrastructure, single-command deploy and teardown |
| Load Balancer | ALB | Path-based routing (/api → backend, / → frontend), health checks |
| Monitoring | CloudWatch + SNS | Centralized logs/metrics, email alerts for critical events |
| Cost Control | AWS Budgets, Cost Explorer | Budget alerts prevent surprise charges |

## Networking

### VPC: `10.0.0.0/16`

| Subnet | CIDR | AZ | Purpose |
|--------|------|----|---------|
| Public A | `10.0.1.0/24` | AZ-1 | ALB, NAT Gateway |
| Public B | `10.0.2.0/24` | AZ-2 | ALB (multi-AZ) |
| Private A | `10.0.10.0/24` | AZ-1 | ECS tasks, RDS |
| Private B | `10.0.20.0/24` | AZ-2 | ECS tasks, RDS |

- **Public subnets** → Internet Gateway for inbound/outbound traffic
- **Private subnets** → NAT Gateway for outbound only (ECR image pulls)
- Single NAT Gateway in Public A (cost-optimised for a student project)

## Security groups

| Security Group | Inbound | Source |
|---------------|---------|--------|
| ALB SG | TCP 80 | `0.0.0.0/0` (Internet) |
| Frontend ECS SG | TCP 80 | ALB SG |
| Backend ECS SG | TCP 8000 | ALB SG |
| RDS SG | TCP 5432 | Backend ECS SG |

No service is directly exposed to the internet except the ALB. RDS is only reachable from the backend containers.

## IAM roles

| Role | Purpose | Policies |
|------|---------|----------|
| ecsTaskExecutionRole | Pull ECR images, write CloudWatch logs | `AmazonECSTaskExecutionRolePolicy` |
| ecsTaskRole | App-level AWS access (if needed) | Minimal / none for this app |

## Database

- **Engine:** PostgreSQL 16 on Amazon RDS
- **Instance:** `db.t3.micro` (free tier eligible)
- **Subnets:** Private subnets (DB subnet group across 2 AZs)
- **Security:** SSL enabled (`DB_SSL=true`), encrypted storage
- **Deletion:** `DeletionPolicy: Delete` — no final snapshot for easy cleanup
- **Schema:** Single table `todos` — auto-created by the app on startup

## Load balancer

**Application Load Balancer** in public subnets.

| Rule | Path | Target Group | Health Check |
|------|------|-------------|-------------|
| Backend | `/api/*`, `/health`, `/docs`, `/openapi.json` | backend-tg (port 8000) | `GET /health` |
| Default | `/*` | frontend-tg (port 80) | `GET /` |

## Auto Scaling

- **Services:** Both frontend and backend
- **Policy:** Target Tracking — average CPU at 50% (configurable)
- **Min/Max:** 1–3 tasks (configurable)
- **Cooldown:** 60 seconds

## Monitoring

### CloudWatch Logs
- `/ecs/<stack>/frontend` and `/ecs/<stack>/backend` — 7-day retention

### CloudWatch Alarms → SNS
| Alarm | Metric | Threshold |
|-------|--------|-----------|
| ALB 5XX | `HTTPCode_ELB_5XX_Count` | > 10 in 5 min |
| Backend CPU | `CPUUtilization` | > 80% for 10 min |

## Cost optimisation

- **Fargate** — pay only for running tasks; smallest size 0.25 vCPU / 512 MB
- **RDS `db.t3.micro`** — free tier eligible for 12 months
- **Single NAT Gateway** — ~$32/month; main cost driver
- **CloudFormation** — no charge for CloudFormation itself
- **AWS Budgets** — set a $10/month alert
- **Clean teardown:** `aws cloudformation delete-stack --stack-name todo-app`

## Deployment

See [infra/README.md](../infra/README.md) for the full deployment guide.

```bash
aws cloudformation deploy \
  --template-file infra/cloudformation.yaml \
  --stack-name todo-app \
  --capabilities CAPABILITY_NAMED_IAM \
  --parameter-overrides \
    FrontendImage=<account>.dkr.ecr.<region>.amazonaws.com/todo-frontend:latest \
    BackendImage=<account>.dkr.ecr.<region>.amazonaws.com/todo-backend:latest \
    DBPassword=YourStr0ngPassw0rd!
```
