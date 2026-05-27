# AWS Final Project: Todo List App

A full-stack Todo List application deployed on AWS using Amazon ECS Fargate.

## Technology stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18 + Vite, served by Nginx |
| Backend | Python 3.12 + FastAPI |
| Database | PostgreSQL 16 (Amazon RDS) |
| Containers | Docker → Amazon ECR → ECS Fargate |
| Load Balancer | Application Load Balancer (ALB) |
| Monitoring | Amazon CloudWatch + SNS |
| Cost Control | AWS Budgets + Cost Explorer |

## Local development

```bash
docker compose up --build
```

- Frontend: http://localhost:8080
- Backend health: http://localhost:8000/health
- API docs (Swagger): http://localhost:8000/docs

## API endpoints

```http
GET    /health          — health check (used by ALB)
GET    /api/todos       — list all todos
POST   /api/todos       — create a todo
PATCH  /api/todos/{id}  — update a todo (title, completed)
DELETE /api/todos/{id}  — delete a todo
```

## AWS deployment

See [docs/architecture.md](docs/architecture.md) for the full architecture, security groups, networking, and step-by-step deployment guide.

### Quick deploy steps

1. Push Docker images to ECR
2. Create VPC with public/private subnets across 2 AZs
3. Create RDS PostgreSQL in private subnets
4. Create ECS Fargate cluster, task definitions, and services
5. Create ALB with path-based routing to backend and frontend
6. Configure Auto Scaling on backend service (CPU 70%, 1-3 tasks)
7. Set up CloudWatch alarms + SNS email notifications
8. Configure AWS Budgets ($10/month alert)

### Push images to ECR

```bash
aws ecr get-login-password --region us-east-1 | docker login --username AWS --password-stdin <account-id>.dkr.ecr.us-east-1.amazonaws.com

docker build -t todo-backend ./backend
docker tag todo-backend:latest <account-id>.dkr.ecr.us-east-1.amazonaws.com/todo-backend:latest
docker push <account-id>.dkr.ecr.us-east-1.amazonaws.com/todo-backend:latest

docker build -t todo-frontend --build-arg VITE_API_URL=http://<alb-dns-name> ./frontend
docker tag todo-frontend:latest <account-id>.dkr.ecr.us-east-1.amazonaws.com/todo-frontend:latest
docker push <account-id>.dkr.ecr.us-east-1.amazonaws.com/todo-frontend:latest
```

### Backend environment variables (ECS Task Definition)

```env
PORT=8000
DB_HOST=<rds-endpoint>
DB_PORT=5432
DB_NAME=appdb
DB_USER=appuser
DB_PASSWORD=<from-secrets-manager>
DB_SSL=true
CORS_ORIGIN=http://<alb-dns-name>
```
