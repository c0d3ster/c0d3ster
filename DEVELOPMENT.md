# Development Setup

This guide will help you get the project up and running on your local machine.

## Prerequisites

Before you begin, ensure you have the following installed:

- **Node.js** 20+ ([Download here](https://nodejs.org/))
- **PostgreSQL** database ([Download here](https://www.postgresql.org/download/))
- **Git** ([Download here](https://git-scm.com/))

## Quick Start

### 1. Clone the Repository

```bash
git clone https://github.com/c0d3ster/c0d3ster.git
cd c0d3ster
```

### 2. Install Dependencies

```bash
pnpm install
```

### 3. Environment Setup

Copy the environment template and configure your variables:

```bash
cp .env.example .env.local
```

Edit `.env.local` with your configuration:

```env
# Database (Neon Postgres)
DATABASE_URL="postgresql://username:password@host.neon.tech/c0d3ster?sslmode=require"

# Authentication (Clerk)
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=your_clerk_publishable_key
CLERK_SECRET_KEY=your_clerk_secret_key
CLERK_WEBHOOK_SECRET=your_clerk_webhook_secret

# Analytics
NEXT_PUBLIC_POSTHOG_KEY=your_posthog_key
NEXT_PUBLIC_POSTHOG_HOST=https://us.i.posthog.com  # or your self-hosted URL

# File Storage (Cloudflare R2)
R2_ACCOUNT_ID=your_account_id
R2_ACCESS_KEY_ID=your_access_key_id
R2_SECRET_ACCESS_KEY=your_secret_access_key
R2_BUCKET_NAME=your_bucket_name
R2_PUBLIC_URL=your_public_url
# Optional: the public bucket for client site photos, and the custom domain connected to it
R2_MEDIA_BUCKET_NAME=your_media_bucket_name
R2_MEDIA_URL=https://media.example.com

# Payments (Stripe)
STRIPE_SECRET_KEY=your_stripe_secret_key
STRIPE_WEBHOOK_SECRET=your_stripe_webhook_signing_secret   # events: checkout.session.completed, customer.subscription.updated, customer.subscription.deleted

# Email (Resend)
RESEND_API_KEY=your_resend_api_key

# Security (Arcjet)
ARCJET_KEY=your_arcjet_key

# Project Provisioning (GitHub)
GITHUB_TOKEN=your_fine_grained_pat   # permissions are listed below
GITHUB_ORG=your_github_org           # defaults to c0d3ster
GITHUB_TEMPLATE_REPO=your_template   # defaults to nextjs-graphql-template
# GitHub App that bootstraps new repos (see below)
GITHUB_APP_ID=your_github_app_id
GITHUB_APP_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----
...
-----END PRIVATE KEY-----"

# Project Provisioning (Vercel)
VERCEL_TOKEN=your_vercel_personal_access_token

# Lead discovery ingest (the-modernizer's `pnpm push-run` sends it as a Bearer token; use the same value there)
DISCOVERY_INGEST_TOKEN=your_random_ingest_token   # e.g. openssl rand -hex 32; unset rejects every push
```

#### `GITHUB_TOKEN` permissions

A fine-grained personal access token owned by `GITHUB_ORG`, with access to all repositories so new client repos
are covered. Repository permissions:

| Permission | Access | Used for |
|---|---|---|
| Administration | Read and write | Creating and deleting client repos |
| Secrets | Read and write | Storing `BOOTSTRAP_TOKEN` |
| Actions | Read and write | Starting the bootstrap workflow, reading workflow runs before a site edit is merged |
| Contents | Read and write | Creating repos from the template, reading source files, site edit branches and merges |
| Pull requests | Read and write | Opening, merging and closing site edit pull requests |
| Commit statuses | Read | Checking a site edit before it is merged |
| Deployments | Read | Preview URL and production deploy state |
| Checks | Read | Naming the failed job. Optional: if the token can't have it, the failed workflow is named instead |
| Metadata | Read | Required by GitHub |

`VERCEL_TOKEN` is also used to read deployments of client repos that have none on GitHub. Without it, those
show as not deployed yet.

#### GitHub App for bootstrapping new repos

After a repo is created from the template, provisioning dispatches the template's `bootstrap.yml` workflow, which
opens a PR that trims the project down to its selected features. That workflow has to push workflow-file changes,
which `GITHUB_TOKEN` cannot do, so it needs a token. The server mints a one-hour GitHub App installation token
limited to the new repo and stores it as the `BOOTSTRAP_TOKEN` secret. The long-lived PAT above never leaves the server.

1. Create a GitHub App (Settings > Developer settings > GitHub Apps) with repository permissions
   **Contents**, **Pull requests** and **Workflows** set to read and write. No webhook is needed.
2. Generate a private key and set `GITHUB_APP_ID` and `GITHUB_APP_PRIVATE_KEY` (the PEM, with `
` for newlines
   if it sits on one line).
3. Install the App on `GITHUB_ORG` with access to all repositories, so repos created later are covered.

### 4. Database Setup

Set your `DATABASE_URL` to a Neon Postgres connection string, then run migrations:

```bash
pnpm db:migrate
```

### 5. Start Development Server

```bash
pnpm dev
```

Your application will be available at [http://localhost:3000](http://localhost:3000)

## Available Scripts

### Development

```bash
pnpm dev          # Start development server
pnpm build        # Build for production
pnpm start        # Start production server
```

### Database

```bash
pnpm db:generate  # Generate new migration
pnpm db:migrate   # Run pending migrations
pnpm db:studio    # Open Drizzle Studio
```

### Testing

```bash
pnpm test         # Run unit tests
pnpm test:watch   # Run tests in watch mode
pnpm test:e2e     # Run end-to-end tests
pnpm test:coverage # Generate coverage report
```

### Code Quality

```bash
pnpm lint         # Run ESLint
pnpm lint:fix     # Fix ESLint issues
pnpm format       # Format code with Prettier
pnpm check:types  # Run TypeScript type checking
pnpm check:deps   # Check for unused dependencies and exports (Knip)
```

### GraphQL Code Generation

```bash
pnpm codegen      # Generate GraphQL types
pnpm codegen:watch # Watch for schema changes
```

## Project Structure

```
c0d3ster/
├── src/
│   ├── app/                 # Next.js app router pages
│   │   └── api/graphql/     # GraphQL API route (Apollo Server)
│   ├── components/          # React components (atoms, molecules, organisms)
│   ├── graphql/             # GraphQL schema, resolvers, and context
│   │   ├── schema/          # type-graphql schema definitions
│   │   ├── resolvers/       # GraphQL resolvers
│   │   ├── context.ts       # GraphQL context setup
│   │   ├── index.ts         # Schema building with type-graphql
│   │   └── generated/       # Auto-generated client types
│   ├── apiClients/          # Apollo Client operations
│   ├── services/            # Business logic and data access
│   ├── models/              # Database models and schemas
│   ├── libs/                # Shared utilities and configurations
│   │   └── ApolloClient.ts  # Apollo Client configuration
│   └── styles/              # Global CSS and styling
├── migrations/              # Database migration files
├── tests/                   # Test files and configurations
└── public/                  # Static assets
```

## Key Technologies

- **Frontend**: Next.js 15, React 19, TypeScript, Tailwind CSS
- **Backend**: GraphQL with Apollo Server, type-graphql, Node.js
- **Client**: Apollo Client for GraphQL operations
- **Database**: PostgreSQL with Drizzle ORM
- **Authentication**: Clerk
- **Testing**: Vitest, Playwright
- **Code Quality**: ESLint, Prettier, TypeScript

## Development Workflow

### 1. Making Changes

1. Create a feature branch: `git checkout -b feature/your-feature-name`
2. Make your changes following the project's coding standards
3. Run tests: `pnpm test`
4. Check code quality: `pnpm lint && pnpm type-check`
5. Commit your changes with a descriptive message

### 2. GraphQL Development

When working with GraphQL:

1. **Define Schema Types**: Use type-graphql decorators in `src/graphql/schema/`

   ```typescript
   @ObjectType()
   export class User {
     @Field(() => String)
     id!: string

     @Field(() => String)
     email!: string
   }
   ```

2. **Implement Resolvers**: Create resolver classes in `src/graphql/resolvers/`

   ```typescript
   @Resolver()
   export class UserResolver {
     @Query(() => User)
     async me() {
       // Implementation
     }
   }
   ```

3. **Add Client Operations**: Define queries/mutations in `src/apiClients/`

   ```typescript
   const GET_ME = gql`
     query GetMe {
       me {
         id
         email
       }
     }
   `
   ```

4. **Generate Types**: Run `pnpm codegen` to generate client types
5. **Use Generated Types**: Import and use types in your components

### 3. Database Changes

When modifying the database:

1. Update your schema in `src/models/`
2. Generate a migration: `pnpm db:generate`
3. Review the generated migration file
4. Run the migration: `pnpm db:migrate`
5. Update your GraphQL schema if needed

## Troubleshooting

### Common Issues

#### Database Connection Issues

- Ensure PostgreSQL is running
- Check your `DATABASE_URL` in `.env.local`
- Verify database exists and is accessible

#### GraphQL Type Generation Issues

- Run `pnpm codegen` manually
- Check for syntax errors in your type-graphql schema
- Ensure all operations are properly defined with `gql` template literals

#### Build Issues

- Clear Next.js cache: `rm -rf .next`
- Delete node_modules: `rm -rf node_modules && pnpm install`
- Check for TypeScript errors: `pnpm type-check`

#### type-graphql Issues

- Ensure `reflect-metadata` is imported at the top of your entry point
- Check that all decorators are properly applied
- Verify resolver classes are included in the `buildSchema` call

### Getting Help

If you encounter issues:

1. Check the [ARCHITECTURE.md](./ARCHITECTURE.md) for technical details
2. Review existing issues in the repository
3. Create a new issue with detailed information about your problem

## Contributing

We welcome contributions! Please see our contributing guidelines for more information on:

- Code style and standards
- Testing requirements
- Pull request process
- Issue reporting

## Additional Resources

- [Next.js Documentation](https://nextjs.org/docs)
- [React Documentation](https://react.dev/)
- [GraphQL Documentation](https://graphql.org/)
- [Apollo Server Documentation](https://www.apollographql.com/docs/apollo-server/)
- [Apollo Client Documentation](https://www.apollographql.com/docs/react/)
- [type-graphql Documentation](https://typegraphql.com/)
- [Drizzle ORM Documentation](https://orm.drizzle.team/)
- [Tailwind CSS Documentation](https://tailwindcss.com/docs)
