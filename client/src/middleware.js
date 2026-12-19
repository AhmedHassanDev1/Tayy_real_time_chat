
import { NextResponse } from "next/server"

export function middleware(req){
  let token=req.cookies.get("access-token")
    if (!token) {
        return NextResponse.redirect(new URL("/",req.url))
     }
}



export const config = {
    matcher: ['/chat','/chat/:path*'],
  }