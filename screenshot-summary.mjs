import { chromium } from 'playwright';

const url = 'https://www.mozpaga.xyz/yzi';
const widths = [1280, 390];

(async () => {
  const browser = await chromium.launch({ headless: true });

  for (const width of widths) {
    const height = width === 1280 ? 900 : 844;
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForTimeout(2000);
    
    // Scroll to section 01 Summary
    const main = await page.$('main');
    if (main) {
      await main.evaluate(el => {
        const summary = document.querySelector('#summary');
        if (summary) {
          el.scrollTop = summary.offsetTop - 100;
        }
      });
    }
    await page.waitForTimeout(500);
    
    await page.screenshot({ 
      path: `/opt/cursor/artifacts/yzi-summary-${width}px.png`,
      fullPage: false
    });
    console.log(`Screenshot saved: yzi-summary-${width}px.png`);
    await context.close();
  }

  await browser.close();
})();
