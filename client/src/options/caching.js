// createdAt is an ISO string from the server; optimistic messages use Date() strings
let toTime=(value)=>{
    if(typeof value==='number') return value
    if(/^\d+$/.test(value)) return Number(value)
    return Date.parse(value)||0
}

let PaginationOption={
    typePolicies: {
    Query: {
        fields: {
           conversations:{
                keyArgs:['archived'], // the archived list is a separate list
                // offset 0 is a fresh list: replace it, so conversations that were left disappear
                merge(existing=[],incoming,{args}){
                    let offset=args?.offset||0
                    return offset?[...existing.slice(0,offset),...incoming]:incoming
                },
            },
            messages: {
                keyArgs: ['conversation_id'],
                merge(existing = [], incoming, { readField }) {
                    let seen=new Set()
                    return [...existing,...incoming]
                        .filter(ref=>{
                            let key=ref?.__ref||ref
                            if(seen.has(key)) return false
                            seen.add(key)
                            return true
                        })
                        .sort((a,b)=>toTime(readField('createdAt',a))-toTime(readField('createdAt',b)))
                },
            }
        }
    }
}
}


let options={
   ...PaginationOption
}

export default options
