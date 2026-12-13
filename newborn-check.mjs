import {chromium} from 'playwright-core'
const b=await chromium.launch()
try{
 const p=await b.newPage();p.setDefaultTimeout(5000)
 await p.goto('http://127.0.0.1:4290')
 await p.locator('aside button').nth(3).click()
 await p.getByRole('button',{name:'Lapte praf · 3'}).click()
 console.log('formule',await p.locator('article').count())
 await p.locator('aside button').nth(4).click()
 await p.getByRole('button',{name:'Lapte praf',exact:true}).click()
 console.log(await p.locator('[name=category]').inputValue())
 await p.locator('.panel header button').click()
 await p.locator('aside button').nth(8).click()
 await p.getByText('Lapte praf în stoc',{exact:true}).click()
 console.log(await p.locator('pre').innerText())
}finally{await b.close()}