# Infrastructure — CloudFormation Deployment Guide

## What the stack creates

The `cloudformation.yaml` template provisions a complete AWS environment:

| Category | Resources |
|----------|-----------|
| **Networking** | VPC, 2 public subnets, 2 private subnets, Internet Gateway, NAT Gateway, route tables |
| **Security** | 4 security groups (ALB, frontend ECS, backend ECS, RDS) |
| **Database** | RDS PostgreSQL `db.t3.micro` in private subnets |
| **Compute** | ECS Fargate cluster with frontend and backend services |
| **Load balancing** | ALB with path-based routing (`/api/*` → backend, `/*` → frontend) |
| **Auto Scaling** | Target tracking policy on CPU utilization for both services |
| **Monitoring** | CloudWatch log groups, ALB 5XX alarm, backend CPU alarm, SNS topic |

## Prerequisites

1. **AWS CLI** configured with credentials (`aws configure`)
2. **Docker** installed
3. Two **ECR repositories** created (see step 1 below)

## Deployment steps

### 1. Create ECR repositories

```bash
aws ecr create-repository --repository-name todo-frontend --region us-east-1
aws ecr create-repository --repository-name todo-backend --region us-east-1
```

### 2. Build and push Docker images

```bash
# Authenticate Docker with ECR
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
REGION=us-east-1

aws ecr get-login-password --region $REGION | \
  docker login --username AWS --password-stdin $ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com

# Build and push backend
docker build -t todo-backend ./backend
docker tag todo-backend:latest $ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/todo-backend:latest
docker push $ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/todo-backend:latest

# Build and push frontend (no VITE_API_URL — uses relative URLs behind ALB)
docker build -t todo-frontend ./frontend
docker tag todo-frontend:latest $ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/todo-frontend:latest
docker push $ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/todo-frontend:latest
```

### 3. Deploy the CloudFormation stack

```bash
aws cloudformation deploy \
  --template-file infra/cloudformation.yaml \
  --stack-name todo-app \
  --capabilities CAPABILITY_NAMED_IAM \
  --parameter-overrides \
    FrontendImage=$ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/todo-frontend:latest \
    BackendImage=$ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com/todo-backend:latest \
    DBName=appdb \
    DBUsername=appuser \
    DBPassword=YourStr0ngPassw0rd! \
    AlarmEmail=your@email.com
```

The stack takes approximately 10–15 minutes (RDS creation is the longest step).

### 4. Get the application URL

```bash
aws cloudformation describe-stacks \
  --stack-name todo-app \
  --query "Stacks[0].Outputs[?OutputKey=='ApplicationURL'].OutputValue" \
  --output text
```

Open the returned URL in a browser.

## Required parameters

| Parameter | Required | Default | Description |
|-----------|----------|---------|-------------|
| `FrontendImage` | Yes | — | ECR image URI for the frontend |
| `BackendImage` | Yes | — | ECR image URI for the backend |
| `DBPassword` | Yes | — | PostgreSQL password (min 8 chars, NoEcho) |
| `DBName` | No | `appdb` | Database name |
| `DBUsername` | No | `appuser` | Database username |
| `DBInstanceClass` | No | `db.t3.micro` | RDS instance type |
| `FrontendContainerPort` | No | `80` | Frontend container port |
| `BackendContainerPort` | No | `8000` | Backend container port |
| `DesiredCount` | No | `1` | Tasks per service |
| `MinCapacity` | No | `1` | Auto Scaling min |
| `MaxCapacity` | No | `3` | Auto Scaling max |
| `TargetCPUUtilization` | No | `50` | CPU scaling target (%) |
| `AlarmEmail` | No | `""` | Email for alarm notifications |

## Delete the stack

```bash
aws cloudformation delete-stack --stack-name todo-app
```

Wait for complete removal:

```bash
aws cloudformation wait stack-delete-complete --stack-name todo-app
```

The stack uses `DeletionPolicy: Delete` on the RDS instance (no final snapshot), so everything cleans up fully.

## Screenshots for the final project report

Take screenshots of the following in the AWS Console:

1. **ECS → Cluster → Services** — both services running
2. **ECS → Cluster → Tasks** — tasks in RUNNING state
3. **EC2 → Load Balancers** — ALB DNS name
4. **EC2 → Target Groups** — both target groups with healthy targets
5. **RDS → Databases** — instance status "Available"
6. **VPC → Your VPCs** — VPC with subnets
7. **VPC → Security Groups** — all 4 security groups
8. **CloudWatch → Log Groups** — `/ecs/todo-app/frontend` and `/ecs/todo-app/backend`
9. **CloudWatch → Alarms** — ALB 5XX alarm and backend CPU alarm
10. **ECS → Service → Auto Scaling** tab — scaling policies
11. **Billing → Budgets** or **Cost Explorer** — cost breakdown
12. **Browser** — working Todo app at the ALB URL

## Local development

The same application runs locally with Docker Compose:

```bash
docker compose up --build
```

Frontend: http://localhost:8080 — Backend: http://localhost:8000/docs
