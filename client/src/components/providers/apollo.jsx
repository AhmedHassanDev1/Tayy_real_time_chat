"use client"
import { ApolloClient, InMemoryCache, ApolloProvider } from "@apollo/client"

import cachOptions from "../../options/caching"
import createUploadLink from "apollo-upload-client/createUploadLink.mjs"

export let client
export let cache=new InMemoryCache(cachOptions)

function apollo({children}) {
   client=new ApolloClient({
    link:createUploadLink({
       uri:process.env.NEXT_PUBLIC_API_URL,
       credentials:'include',
       headers:{
        'Apollo-Require-Preflight':'true'
      },
      }),

    cache
  })
  return (
    <ApolloProvider client={client}>{children}</ApolloProvider>
  )
}

export default apollo
