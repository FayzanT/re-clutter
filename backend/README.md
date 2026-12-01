# Backend

How the backend is laid out, and how to run, test and extend it.

Setup for the whole repo is in the root `README.md`. Deploying to a new AWS account: `docs/architecture/environments.md`. The capstone team's original tutorial is kept in `docs/old-capstone/backend-tutorial.md`; do not run its deployment steps, which target their AWS account.

## Run and test the backend

| Folder | What it is |
| --- | --- |
| `api/` | 34 Go Lambdas, one folder each (32 API routes, the authorizer, and `ansible/run-task`, an SQS consumer). Shared code in `generic/` and `ansible/shared/`. |
| `infra/` | Terraform that deploys Clutter itself into Clutter's AWS account, plus the customer templates (`modules/s3/uploads/aws/`) and the two runner images (`modules/fargate/ecr-scripts/`) |
| `storage-sql/` | A's Postgres schema (`application-tables.sql`), the resource seed (`seed-resources.sql`), and B's tables (`adapter-tables.sql`, which B applies at every start-up) |
| `infra-state-bootstrap/` | bootstraps the S3 bucket and DynamoDB lock table for `infra/`'s own state |
| `adapter/` | B, the adapter layer: its API (`cmd/api`), run task (`cmd/runtask`) and connectors; how to run and test it is in `adapter/README.md` |
| `collaboration/` | the live sync service (Node): several people edit one building-block diagram; how to run and test it is in `collaboration/README.md` |
| `devserver/` | dev-only: runs the real Lambdas locally behind an API Gateway stand-in (ours, not the capstone team's) |

Run from the repo root:

| Do this | Command | Expected result |
| --- | --- | --- |
| Compile and vet | `go -C backend/api build ./...` and `go -C backend/api vet ./...` | pass |
| A's unit tests | `go -C backend/api test ./...` | 30 packages `ok`, with no AWS or database. `TestGenerateOnly` in `terraform-engine/create` is an integration test: it skips unless `TEMPLATE_BUCKET_NAME` names a live template bucket. The tests in `tests/generic` that need Postgres skip when they cannot connect. |
| B's unit tests | `go -C backend/adapter test ./...` | every package `ok`; the list and what skips without Docker or Terraform are in `adapter/README.md` § Checks and expected results |
| A2's tests | `go -C backend/devserver test ./...` | every package `ok`; one of them is the live cross-tenant test, which skips without the running backend (`devserver/README.md`) |
| The live sync service's tests | `npm run typecheck` and `npm test` in `backend/collaboration`, after `npm ci` there | no errors; 133 tests pass |
| A2's scripts | `backend/devserver/test-scripts.sh` (the doctor, `devstack.sh` and every script's `--help`, against fake tools) | ends with `0 failed` |
| Run every route locally | `npm run dev`, then `npm run smoke` | 0 fail for A and for B; the expected breakdown is in `devserver/README.md` |
| Load the schema | `npm run dev` does it | A's 11 tables and 5 resources, then B's tables |
| Validate the platform Terraform | `cp -R backend/infra "$TMPDIR/infra"`, then `terraform -chdir="$TMPDIR/infra" init -backend=false` and `terraform -chdir="$TMPDIR/infra" validate` (a copy, so `init` never touches the real state backend) | pass; `fmt -check` fails on 6 files, all unformatted in the capstone's code (tag `capstone-original`) and left as they were (`variables.tf`, `modules/api-gateway/main.tf`, `modules/fargate/outputs.tf`, `modules/fargate/variables.tf`, `modules/s3/main.tf`, `modules/templates/api-lambda-integration/main.tf`; formatting the CRLF ones would rewrite every line) |
| Build for AWS | `backend/api/build.sh` (all 34 Lambdas, linux/arm64 zips in each `deploy/`) | the deploy command runs it (`docs/architecture/environments.md` § Credentials day) |

A's lint results, recorded and not fixed (ADR-006 limits changes to A):

| Linter | Result |
| --- | --- |
| `gofmt -l backend/api` | 52 of 144 files, 50 of them because they use CRLF line endings (stored that way in git) |
| staticcheck (`go run honnef.co/go/tools/cmd/staticcheck@2025.1.1 ./...` in `backend/api`) | 6: 4 nil contexts in `tests/generic`, 2 simplifications in `terraform-command-runner` |
| shellcheck (`build.sh`, `build_linux.sh`, the two runner `entrypoint.sh` and `build-and-push.sh`) | 2 warnings: the unused variable `ZIP_FILE` in `build.sh` and in `build_linux.sh` |
| devserver (`go -C backend/devserver vet ./...`, `test ./...`, shellcheck) | clean |

### Adding a Lambda or a route

1. A folder under `api/` with a `main.go` that calls `lambda.Start`.
2. Add it to `api/build.sh` and `api/build_linux.sh`.
3. In `infra/main.tf`: a `lambda` module, an `api-path` module, an `api-lambda-integration` module (give it `jwt_authorizer_id` unless the route is meant to be public), the CORS module, and a request model under `modules/templates/api-models/schemas/` if it takes a body.
4. Add it to `devserver/internal/routes/routes.go`. `go -C backend/devserver test ./...` fails until the table matches `main.tf`.
5. If it takes an organization, project, diagram, run or account id: check membership and that the child belongs to the organization.
6. Run the smoke test; it must stay at 0 fail.

## Inside `api/` and `infra/`

- Each Lambda is a folder with a `main.go` (and often an `internal/` package). `build.sh` compiles each into a `bootstrap` binary for linux/arm64 and zips it into the folder's `deploy/bootstrap.zip`, which the platform Terraform uploads. Its Lambda list is kept by hand.
- `api/generic/` is the shared code: the `Response()` helper, Postgres access, the membership check (`CheckOrganizationMembershipPSQL`), the region list. `api/ansible/shared/` is shared by the Ansible Lambdas (but `ansible/run-task` holds its own copy).
- `api/terraform-engine/create/` is the generator; its internals are in its own `README.md`.
- In `infra/`: `main.tf` calls every module; `modules/` holds `api-gateway`, `fargate` (A's ECS cluster, task definitions, ECR and the two runner images), `adapter-service` (B's own cluster, API service behind a load balancer, run task, buckets and roles), `s3` (the buckets and every uploaded template) and `templates` (one `lambda`, `api-path`, `api-lambda-integration`, CORS and request-model module per route); `backend.tf` points at the remote state; `providers.tf` sets the AWS provider; `variables.tf` lists the inputs, whose values go in `prod.tfvars` (copied from `prod.tfvars.example`), which holds secrets and is never committed.
- After a rebuild, `terraform apply` reports Lambdas as changed even when the code did not change: Terraform compares the zip's hash, and a new zip has a new hash.
