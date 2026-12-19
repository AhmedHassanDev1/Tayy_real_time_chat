import NextAuth from "next-auth"

import credentialsProvider from "next-auth/providers/credentials"

export const AuthOptions={
    session: {
        strategy: "jwt",
        maxAge: 30 * 24 * 60 * 60
    } ,


    providers:[

        credentialsProvider({
          name:"credentials",
        async authorize(credentials, req) {
            // identity comes from the backend session cookie; posted fields are ignored
            let res=await fetch(`${process.env.AUTH_INTERNAL_URL || process.env.NEXT_PUBLIC_AUTH_URL}/me`,{
              headers:{cookie:req?.headers?.cookie||''},
              cache:'no-store'
            })
            if (!res.ok) return null

            let {_id,name,email,image}=await res.json()
            return {id:_id,_id,name,email,image}
          }
        })
    ] ,


    callbacks:{

     async jwt({user,token}){

          if (user) {
              token._id=user._id
              return token
            }
            return token
     },
     async session({token,session}){
      if (token) {
          session.user._id=token._id
          return session
      }
      return session

     }
   }
}

const handler = NextAuth(AuthOptions)

export { handler as GET, handler as POST }
