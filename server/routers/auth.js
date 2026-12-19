import express from "express"
import { Signup ,Login , LogOut} from "../Services/authService.js"

let Router=express.Router()



Router.post("/signup",Signup)

Router.post("/login",Login)

Router.delete("/logout",LogOut)

export default Router