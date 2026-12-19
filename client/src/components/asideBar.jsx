"use client"
import { asideBarItems } from "@/constants"
import { usePathname } from "next/navigation"
import classNames from "classnames"
import Link from "next/link"
import { signOut } from "next-auth/react"
import { IoLogOutOutline } from "react-icons/io5"
function asideBar() {
  let pathName=usePathname()
  let logOut=async()=>{
    try {
      await fetch(`${process.env.NEXT_PUBLIC_AUTH_URL}/logout`,{method:'DELETE',credentials:'include'})
    } finally {
      await signOut({callbackUrl:'/'})
    }
  }
  return (
    <aside className="aside-bar">
       {asideBarItems.map(el=>{
         return <Link
                  key={el.title}
                  href={el.href}
                  className={classNames({" relative p-2 rounded-md text-xl cursor-pointer":true},
                            {"bg-gray-200 opacity-100":el.href===pathName},
                            {" opacity-65":el.href!==pathName})}>
                    <el.icon/>
                </Link>
       })}
       <button
          type="button"
          aria-label="log out"
          onClick={logOut}
          className=" relative p-2 rounded-md text-xl cursor-pointer opacity-65">
            <IoLogOutOutline/>
       </button>
    </aside>
  )
}

export default asideBar
