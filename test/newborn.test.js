import test from 'node:test'
import assert from 'node:assert/strict'
import {initial} from '../src/memory.js'
import {expand} from '../src/newborn.js'
import {answer,analyze} from '../src/analysis.js'
test('extinderea nu dublează sursele sau produsele',()=>{
const v=expand(initial());assert.deepEqual(expand(v),v);assert.equal(v.products.length,15);assert.equal(v.shops.length,20)
})
test('lapte la kg și filtrare separată de scutece',()=>{
const v=expand(initial());const p=v.products.find(x=>x.category==='Lapte praf')
for (const x of [p,v.products[0]])v.history.push({id:x.id,at:new Date().toISOString(),price:80,stock:true,shipping:null})
const r=answer('Lapte praf în stoc',analyze(v));assert.match(r,/100.00 RON\/kg/);assert.doesNotMatch(r,/Pampers/)
})