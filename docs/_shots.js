const { chromium } = require('playwright-core');

const BASE = 'http://localhost:8000';
const OUT = 'docs/screenshots/';

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

  // 1. Login — sign-in pane
  await page.goto(BASE + '/login.html', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: OUT + '01-login.png' });

  // 2. Sign-up pane
  await page.click('#sup');
  await page.waitForTimeout(900);
  await page.screenshot({ path: OUT + '02-signup.png' });

  // 3. OTP verify step (forced visible for the shot)
  await page.evaluate(() => {
    document.getElementById('f2').style.display = 'none';
    document.getElementById('btn2').style.display = 'none';
    document.getElementById('upLinks').style.display = 'none';
    document.getElementById('upTitle').textContent = 'Check your inbox';
    document.getElementById('upSub').innerHTML = 'We sent a 6-digit code to <b>partner@panterranetworks.com</b>';
    document.getElementById('vstep').style.display = 'block';
    const d = document.querySelectorAll('#otp .od');
    d[0].value = '4'; d[0].classList.add('full');
    d[1].value = '2'; d[1].classList.add('full');
    d[2].focus();
  });
  await page.waitForTimeout(500);
  await page.screenshot({ path: OUT + '03-verify-code.png' });

  // Demo session for interior pages
  await page.evaluate(() => localStorage.setItem('ptb-auth', '1'));

  // 4. Home dashboard
  await page.goto(BASE + '/index.html', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: OUT + '04-home.png' });

  // 5. Builder view (first card)
  await page.click('.card[data-src]');
  await page.waitForTimeout(2500);
  await page.screenshot({ path: OUT + '05-builder.png' });

  // 6. Settings
  await page.goto(BASE + '/index.html', { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  await page.click('#navSettings');
  await page.waitForTimeout(800);
  await page.screenshot({ path: OUT + '06-settings.png' });

  await browser.close();
  console.log('done');
})().catch(e => { console.error(e); process.exit(1); });
