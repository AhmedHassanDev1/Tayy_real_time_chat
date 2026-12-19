import SessionProvider from "./session"
import ApolloProvider from "./apollo"
export default function index({children}) {
  return (
    <SessionProvider>
      <ApolloProvider>
         {children}
      </ApolloProvider>
    </SessionProvider>
  )
}
