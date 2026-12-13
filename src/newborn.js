import products from '../config/newborn.json' with {type:'json'}
import {randomUUID} from 'node:crypto'
import {validate} from './memory.js'
export function expand(s){
 const v=structuredClone(s)
 for(const [url,shop,name,brand,variant,category,qty=1,unit='buc'] of products){
 const host=new URL(url).host
 if(!v.shops.some(x=>x.host===host))v.shops.push({host,id:randomUUID(),name:shop})
 if(!v.products.some(x=>x.url===url))v.products.push({id:randomUUID(),url,name,brand,variant,category,qty,unit})
 }
 return validate(v)
}