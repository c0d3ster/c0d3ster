import 'reflect-metadata'
import type { GraphQLSchema } from 'graphql'

import { buildSchema } from 'type-graphql'

import {
  contactService,
  fileService,
  invoiceService,
  leadService,
  projectInferenceService,
  projectRequestService,
  projectService,
  siteEditorService,
  subscriptionService,
  userService,
} from '@/services'

import { createContext } from './context'
import {
  ContactResolver,
  DashboardResolver,
  FileResolver,
  InvoiceResolver,
  LeadResolver,
  ProjectRequestResolver,
  ProjectResolver,
  SiteEditorResolver,
  UserResolver,
} from './resolvers'
import { StatusUpdateResolver } from './resolvers/StatusUpdateResolver'

// // --- Define a dummy class for JSON scalar mapping ---
// class JSONType {}

// // --- Custom JSON scalar ---
// const JSONScalar = new GraphQLScalarType({
//   name: 'JSON',
//   description: 'JSON custom scalar type',
//   serialize(value) {
//     return value
//   },
//   parseValue(value) {
//     return value
//   },
//   parseLiteral(ast) {
//     if (ast.kind === Kind.OBJECT) {
//       return ast
//     }
//     return null
//   },
// })

// --- Singleton schema caching (important for Next.js) ---
let schemaPromise: Promise<GraphQLSchema> | null = null

async function createSchema(): Promise<GraphQLSchema> {
  if (!schemaPromise) {
    schemaPromise = buildSchema({
      resolvers: [
        UserResolver,
        DashboardResolver,
        ProjectResolver,
        ProjectRequestResolver,
        StatusUpdateResolver,
        ContactResolver,
        FileResolver,
        InvoiceResolver,
        LeadResolver,
        SiteEditorResolver,
      ],
      validate: false,
      // scalarsMap: [{ type: JSONType, scalar: JSONScalar }],
      container: {
        get(someClass) {
          if (someClass === UserResolver) return new UserResolver(userService, fileService)
          if (someClass === ProjectResolver)
            return new ProjectResolver(projectService, userService, fileService)
          if (someClass === ProjectRequestResolver)
            return new ProjectRequestResolver(
              projectRequestService,
              userService,
              projectInferenceService
            )
          if (someClass === FileResolver)
            return new FileResolver(
              fileService,
              projectService,
              userService,
              projectRequestService
            )
          if (someClass === InvoiceResolver)
            return new InvoiceResolver(
              invoiceService,
              userService,
              subscriptionService
            )
          if (someClass === LeadResolver)
            return new LeadResolver(leadService, userService)
          if (someClass === SiteEditorResolver)
            return new SiteEditorResolver(siteEditorService, userService)
          if (someClass === ContactResolver)
            return new ContactResolver(contactService)
          if (someClass === DashboardResolver)
            return new DashboardResolver(
              userService,
              projectService,
              projectRequestService
            )
          if (someClass === StatusUpdateResolver)
            return new StatusUpdateResolver(userService)
          throw new Error(`Unregistered resolver class: ${String(someClass)}`)
        },
      },
    })
  }
  return schemaPromise
}

export { createContext, createSchema }
