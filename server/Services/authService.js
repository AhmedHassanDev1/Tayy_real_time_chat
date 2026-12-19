import {body,validationResult} from "express-validator"
import { query } from "../models/index.js";
import {hashing,compareHashing} from "../utils/hashing.js"
import {genJwt} from "../utils/jwt.js"
import asyncHandler from "express-async-handler"
export let validatorErrorHanling=(req,res,next)=>{
    let errors=validationResult(req)

   if (errors.errors.length) {
      return res.status(400).json({message:errors.array()[0].msg})
    }
   return next();
}



export let Signup=[
  body("name").trim().notEmpty().withMessage("usename is required"),
  body("email").trim().isEmail().withMessage("email is not valid").
  custom(async email=>{
    let {rowCount}=await query('SELECT 1 FROM users WHERE email=$1',[email])
    if(rowCount) throw new Error("email is already exist")
  }),
  body("password").trim().notEmpty().withMessage("password is required").
  isLength({min:8}).withMessage("Password must be at least 8 characters"),
  validatorErrorHanling,
 asyncHandler( async(req,res)=>{

      let {name,email,password}=req.body

      let hash=await hashing(password)
      let {rows:[user]}=await query(
        'INSERT INTO users (name,password,email) VALUES ($1,$2,$3) RETURNING image',
        [name,hash,email]
      )
      res.status(200).json({name,email,image:user.image})

  } )
]


export let Login=[
  body("email").trim().isEmail().withMessage("email is not valid").
  custom(async email=>{
    let {rowCount}=await query('SELECT 1 FROM users WHERE email=$1',[email])
    if(!rowCount) throw new Error("email is not exist")
  }),
  validatorErrorHanling,
  asyncHandler(async(req,res)=>{
    let {email,password}=req.body

    let {rows:[user]}=await query('SELECT _id,name,image,password FROM users WHERE email=$1',[email])
    let {_id,name,image,password:hash}=user
    let passwordValid=await compareHashing(password,hash)
    if (!passwordValid) throw new Error("password is not valid")
    image=image||null
    let jwt= genJwt({_id,name,email})

    res.cookie("access-token",jwt,{maxAge:(1000*60*60*24*30),httpOnly:false})
    res.json({_id,name,email,image})

  })
]

export let LogOut=async(req,res,next)=>
   asyncHandler(async(req,res,next)=>{


  })
