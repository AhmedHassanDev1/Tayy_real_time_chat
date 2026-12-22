"use client"
import { ApolloClient, InMemoryCache, ApolloProvider } from "@apollo/client"
import createUploadLink from "apollo-upload-client/createUploadLink.mjs"
import cachOptions from "../../options/caching"

export const cache = new InMemoryCache(cachOptions)
export const client = new ApolloClient({
  link: createUploadLink({
    uri: process.env.NEXT_PUBLIC_API_URL,
    credentials: "include",
    headers: { "Apollo-Require-Preflight": "true" }
  }),
  cache
})

export default function Apollo({ children }) {
  return <ApolloProvider client={client}>{children}</ApolloProvider>
}
