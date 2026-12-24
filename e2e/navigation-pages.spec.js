import {test, expect} from "@playwright/test";
const paths=[["Modes","/modes/","Game modes"],["Features","/features/","Game features"],["How it works","/how-it-works/","How SYNC works"],["Other SYNCs","/worlds/","Other SYNC experiences"]];
for(const width of [390,1280]) test(`dedicated navigation and guest setup at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:844}); await page.emulateMedia({reducedMotion:"reduce"});
  await page.route("**/api/**",r=>r.abort());
  await page.goto("/");
  const nav=page.getByRole("navigation",{name:"Explore SYNC"});
  await expect(nav).toBeVisible();
  for(const [label,path,heading] of paths){
    const link=nav.getByRole("link",{name:label,exact:true});
    await link.focus();await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(path+"$"));
    await expect(page.getByRole("heading",{name:heading,exact:true})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true);
    await page.reload();await expect(page.getByRole("heading",{name:heading,exact:true})).toBeVisible();
    await page.goBack(); await expect(page.locator("#create")).toBeVisible();
  }
  await page.locator("#join").click();await expect(page.getByLabel("ROOM CODE")).toBeVisible();
  await expect(page.getByLabel("NICKNAME")).toBeVisible();
  await page.locator("#exitGame").click();await page.locator("#create").click();
  await expect(page.getByLabel("YOUR NICKNAME")).toBeVisible();
});
