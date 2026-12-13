const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.resolve(process.argv[2] || '_site');
const pages = {
  de: { quote: 'konfigurator.html', contact: 'Kontakt', terms: 'Die AGB für kernprojekt sind in Vorbereitung.', imprint: 'Das Impressum für kernprojekt ist in Vorbereitung.', privacy: 'Offertanfragen werden über Formspree an kernprojekt zugestellt. Die vollständige Datenschutzerklärung ist in Vorbereitung.' },
  en: { quote: 'configurator.html', contact: 'Contact', terms: 'The terms for kernprojekt are being prepared.', imprint: 'The legal notice for kernprojekt is being prepared.', privacy: 'Quote requests are sent to kernprojekt through Formspree. The full privacy notice is being prepared.' },
  fr: { quote: 'configurator.html', contact: 'Contact', terms: 'Les conditions de kernprojekt sont en préparation.', imprint: 'Les mentions légales de kernprojekt sont en préparation.', privacy: 'Les demandes d’offre sont transmises à kernprojekt via Formspree. La déclaration de confidentialité complète est en préparation.' },
  it: { quote: 'configurator.html', contact: 'Contatto', terms: 'Le condizioni di kernprojekt sono in preparazione.', imprint: 'Le note legali di kernprojekt sono in preparazione.', privacy: 'Le richieste di offerta sono trasmesse a kernprojekt tramite Formspree. L’informativa sulla privacy completa è in preparazione.' },
};

function list(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? list(file) : [file];
  });
}

const relative = (file) => path.relative(root, file).split(path.sep).join('/');
const from = (file, target) => path.posix.relative(path.posix.dirname(file), target);
const brand = (value) => value.replace(/arclap/gi, 'kernprojekt');
const files = list(root);
const paths = new Set(files.map(relative));

function originalLink(value, file, locale) {
  if (/^mailto:[^"']+@(?:www\.)?arclap\.(?:ch|com)$/i.test(value) || /^tel:\+41444404000$/.test(value)) {
    return from(file, locale + '/' + pages[locale].quote);
  }
  if (!/^https?:\/\/(?:www\.)?arclap\.(?:ch|com|app|live)(?:[/?#]|$)/i.test(value)) return value;
  const source = new URL(value.replace(/&amp;/g, '&'));
  let target = decodeURIComponent(source.pathname).replace(/^\//, '');
  if (!target || target.endsWith('/')) target += 'index.html';
  const candidates = [target, (source.hostname.endsWith('.com') ? 'en/' : locale + '/') + target, 'de/' + target];
  const directory = path.posix.dirname(target).split('/')[0];
  if (source.hostname.endsWith('.com')) candidates.push('en/' + directory + '.html', 'de/blog.html');
  const found = candidates.find((candidate) => paths.has(candidate)) || locale + '/index.html';
  return from(file, found) + source.search.replace(/&/g, '&amp;') + source.hash;
}

function transformHtml(html, file, locale) {
  const settings = pages[locale];
  const quote = from(file, locale + '/' + settings.quote);
  const base = path.posix.basename(file);
  const legal = { 'impressum.html': 'imprint', 'imprint.html': 'imprint', 'datenschutz.html': 'privacy', 'privacy.html': 'privacy', 'agb.html': 'terms', 'terms.html': 'terms' }[base];
  if (legal) {
    const body = /<section\b[^>]*>\s*<div class="(?:lgl|legal)">[\s\S]*?<\/section>/i;
    assert.match(html, body, file);
    html = html.replace(body, '<section class="sec container"><div class="legal"><p>' + settings[legal] + '</p></div></section>');
  }
  if (legal || ['kontakt.html','contact.html'].includes(base)) {
    html = html.replace(/(<meta\b[^>]*\b(?:name|property)="(?:description|og:description|twitter:description)"[^>]*\bcontent=)"[^"]*"/gi,
      (_, prefix) => prefix + '"' + (legal ? settings[legal] : settings.contact + ' · kernprojekt') + '"');
  }
  html = html
    .replace(/<a\b(?=[^>]*\bhref="https?:\/\/(?:www\.)?linkedin\.com\/company\/arclap\/?")[^>]*>[\s\S]*?<\/a>/gi, '')
    .replace(/<p class="adr"><b>Arclap AG<\/b>[\s\S]*?<\/p>\s*<p class="adr">[\s\S]*?<\/p>/gi,
      '<p class="adr"><a href="' + quote + '">' + settings.contact + '</a></p>')
    .replace(/<div class="fact">(?:(?!<\/div>)[\s\S])*(?:@arclap\.ch|Gotthardstrasse|\+41444404000)(?:(?!<\/div>)[\s\S])*<\/div>/gi, '')
    .replace(/<img\b(?=[^>]*\bsrc="[^"]*\/arclap-horizontal-dark\.svg")[^>]*>/gi, '<span class="kernprojekt-wordmark">kernprojekt</span>')
    .replace(/<link\b(?=[^>]*\brel="(?:icon|apple-touch-icon)")[^>]*>/gi, '')
    .replace(/<head\b[^>]*>/i, '$&\n<link rel="icon" type="image/svg+xml" href="' + from(file, 'assets/kernprojekt-icon.svg') + '"><link rel="stylesheet" href="' + from(file, 'assets/kernprojekt-brand.css') + '">')
    .replace(/(\b(?:href|src|poster|data-href)=)"([^"]+)"/gi, (_, prefix, value) => prefix + '"' + originalLink(value, file, locale) + '"')
    .replace(/(?:https?:\/\/)?(?:www\.)?arclap\.(?:ch|com|app|live)(?:\/[a-z0-9._/-]+)?/gi, 'kernprojekt')
    .replace(/\b[\w.+-]+@kernprojekt\b/gi, 'kernprojekt')
    .replace(/\bArclap AG\b/gi, 'kernprojekt')
    .replace(/Gotthardstrasse 14(?:,?\s*(?:CH-)?6300\s+Zug)?|\+41\s*44\s*440\s*40\s*00/gi, '');
  return brand(html);
}

let pageCount = 0;
for (const file of files) {
  const name = relative(file);
  const locale = name.split('/')[0];
  if (pages[locale] && name.endsWith('.html')) {
    const before = fs.readFileSync(file, 'utf8');
    const after = transformHtml(before, name, locale);
    assert.doesNotMatch(after, /arclap/i, name);
    if (before.includes('arclap-horizontal-dark.svg')) assert.match(after, /class="kernprojekt-wordmark"/, name);
    fs.writeFileSync(file, after);
    pageCount++;
  } else if (/\.(css|js)$/.test(name)) {
    const before = fs.readFileSync(file, 'utf8');
    const after = brand(before.replace('https://www.arclap.com/blog.html', '../de/blog.html'));
    if (after !== before) fs.writeFileSync(file, after);
  }
}

for (const file of files.filter((f) => /arclap/i.test(path.basename(f)))) {
  if (path.basename(file) === 'arclap-horizontal-dark.svg') fs.unlinkSync(file);
  else fs.renameSync(file, path.join(path.dirname(file), brand(path.basename(file))));
}

fs.writeFileSync(path.join(root, 'assets/kernprojekt-brand.css'), [
  "@font-face{font-family:Manrope;src:url('fonts/manrope-variable.ttf') format('truetype');font-style:normal;font-weight:200 800;font-display:swap}",
  '.kernprojekt-wordmark{font-family:Manrope,Inter,system-ui,sans-serif;font-size:26px;font-weight:800;line-height:1;letter-spacing:-.065em;display:inline-block;white-space:nowrap;color:#171b19}',
  'header .logo,.mnav a:has(>.kernprojekt-wordmark){text-decoration:none}',
  'footer .kernprojekt-wordmark{color:inherit;font-size:28px}',
  '@media(max-width:600px){.kernprojekt-wordmark{font-size:23px}}',
  '',
].join('\n'));
fs.writeFileSync(path.join(root, 'assets/kernprojekt-icon.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#171b19"/><path d="M20 13v38h8V39l4-4 12 16h10L38 29l14-14H41L28 29V13z" fill="#fff"/></svg>');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'site.webmanifest'), 'utf8'));
Object.assign(manifest, { name: 'kernprojekt', short_name: 'kernprojekt', start_url: './', icons: [{ src: 'assets/kernprojekt-icon.svg', sizes: 'any', type: 'image/svg+xml' }] });
fs.writeFileSync(path.join(root, 'site.webmanifest'), JSON.stringify(manifest, null, 2) + '\n');
assert.ok(pageCount > 150, 'Unexpected number of branded pages');
console.log('Applied kernprojekt branding to ' + pageCount + ' pages.');


 // Replace the German about-page founder section with the supplied team photo.
{
  const about = path.join(root, 'de', 'ueber-uns.html');
  const photo = path.resolve(__dirname, '..', 'IMG_9591.jpeg');
  const destination = path.join(root, 'assets', 'dario-und-dario.jpeg');
  assert.ok(fs.existsSync(photo), 'Missing uploaded team photo');
  const html = fs.readFileSync(about, 'utf8');
  const sections = [...html.matchAll(/<section\b[^>]*>[\s\S]*?<\/section\s*>/gi)];
  const matches = sections.filter(m => /Ali\s+Farhat/i.test(m[0]) && /<img\b/i.test(m[0]));
  assert.equal(matches.length, 1, 'Expected one founder section with portrait');
  const replacement = '<section class="sec container"><img src="../assets/dario-und-dario.jpeg" alt="Dario &amp; Dario" style="display:block;width:100%;max-width:900px;height:auto;margin:0 auto"></section>';
  fs.copyFileSync(photo, destination);
  fs.writeFileSync(about, html.replace(matches[0][0], replacement));
}

// Normalize German brand grammar across every generated German HTML page.
{
  const articles = /\b(?:die|der|den|dem|das|des|eine|einer|einem|einen|eines|ein)(?:\s|&nbsp;|&#160;)+(?=(?:<[^>]+>\s*)*kernprojekt\b(?![-\w.]))/gi;
  const brandText = /\bKernprojekt\b/gi;
  let checked = 0, changed = 0;
  for (const file of list(root)) {
    if (!file.endsWith('.html')) continue;
    const name = relative(file);
    let html = fs.readFileSync(file, 'utf8');
    const before = html;
    if (name.startsWith('de/')) {
      html = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>|<!--[\s\S]*?-->|<[^>]+>|[^<]+/gi, token => {
        if (token.startsWith('<')) {
          if (/^<(?:meta|img)\b/i.test(token)) return token.replace(/(\b(?:content|alt|title)=")([^"]*)"/gi, (_, prefix, value) => prefix + value.replace(articles, '').replace(brandText, 'kernprojekt') + '"');
          return token;
        }
        return token.replace(articles, '').replace(brandText, 'kernprojekt');
      });
      // Also handle articles separated from the brand by inline emphasis.
      html = html.replace(/\b(?:die|der|den|dem|das|des)(?:\s|&nbsp;)+(?=<(?:strong|b|em|span)\b[^>]*>\s*kernprojekt\b(?![-\w.]))/gi, '');
    }
    checked++;
    if (html !== before) { fs.writeFileSync(file, html); changed++; }
    if (name.startsWith('de/')) {
      const visible = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, '');
      if (/\b(?:die|der|den|dem|das|des)\s+kernprojekt\b(?![-\w.])/i.test(visible)) console.warn('Review remaining brand article: ' + name);
    }
  }
  console.log('Brand grammar audit: ' + checked + ' HTML pages checked, ' + changed + ' updated.');
}

// Install the standalone K mark in all generated pages and logo assets.
{
  const svg = fs.readFileSync(path.resolve(__dirname, '..', 'kernprojekt-logo.svg'), 'utf8');
  const asset = path.join(root, 'assets', 'kernprojekt-logo.svg');
  fs.writeFileSync(asset, svg);
  fs.writeFileSync(path.join(root, 'assets', 'kernprojekt-icon.svg'), svg);
  let count = 0;
  for (const file of list(root)) {
    const name = relative(file);
    if (/\.svg$/i.test(name) && /(?:kernprojekt|brand)[-_].*(?:logo|horizontal|mark)|(?:logo|mark)[-_].*kernprojekt/i.test(name) && file !== asset) fs.writeFileSync(file, svg);
    if (!name.endsWith('.html')) continue;
    let html = fs.readFileSync(file, 'utf8');
    const src = from(name, 'assets/kernprojekt-logo.svg');
    html = html.replace(/<span class="kernprojekt-wordmark">kernprojekt<\/span>/gi, '<img class="kernprojekt-symbol" src="' + src + '" alt="kernprojekt">');
    html = html.replace(/<img\b[^>]*>/gi, tag => /(?:src|alt)="[^"]*(?:kernprojekt[-_](?:horizontal|logo|mark)|(?:logo|mark)[-_]kernprojekt)[^"]*"/i.test(tag) ? tag.replace(/\bsrc="[^"]*"/i, 'src="' + src + '"').replace(/\bsrcset="[^"]*"/gi, '') : tag);
    // Brand badges use a small inline SVG immediately before their label.
    html = html.replace(/(<(?:span|div|a|button)\b[^>]*class="[^"]*(?:badge|eyebrow|pill|kicker|tag)[^"]*"[^>]*>\s*)<svg\b[^>]*>[\s\S]*?<\/svg>(?=\s*(?:So funktioniert es|How it works|Comment ça marche|Come funziona))/gi, '$1<img class="kernprojekt-badge-symbol" src="' + src + '" alt="">');
    fs.writeFileSync(file, html);
    count++;
  }
  fs.appendFileSync(path.join(root, 'assets/kernprojekt-brand.css'), '\n.kernprojekt-symbol{display:inline-block;width:34px;height:28px;object-fit:contain;vertical-align:middle}footer .kernprojekt-symbol{filter:brightness(0) invert(1)}.kernprojekt-badge-symbol{display:inline-block;width:14px;height:14px;object-fit:contain;vertical-align:middle}\n');
  console.log('K logo installed; HTML pages processed: ' + count);
}

 // Replace the legacy badge dot graphic using the verified HTML class.
 fs.appendFileSync(path.join(root,'assets/kernprojekt-brand.css'), '\n.badge .dot{display:inline-block!important;width:14px!important;height:14px!important;border:0!important;border-radius:0!important;background:currentColor!important;box-shadow:none!important;mask:url("kernprojekt-logo.svg") center/contain no-repeat!important;-webkit-mask:url("kernprojekt-logo.svg") center/contain no-repeat!important;animation:none!important}.badge .dot::before,.badge .dot::after{content:none!important;display:none!important}\n');

 // Restore the name beside the header symbol and connect contact preview forms.
{
  for(const file of list(root)){
    if(!file.endsWith('.html')) continue;
    let html=fs.readFileSync(file,'utf8');
    html=html.replace(/<header\b[\s\S]*?<\/header>/gi, header=>header.replace(/(<img\b[^>]*class="kernprojekt-symbol"[^>]*>)/i,'$1<span class="kernprojekt-header-name">Kernprojekt</span>'));
    if(/^(de\/kontakt|(?:en|fr|it)\/contact|it\/contatto)\.html$/.test(relative(file))){
      html=html.replace(/<script\b[^>]*>[^<]*data-preview-form[\s\S]*?<\/script>/gi,'');
      html=html.replace(/<form\b[^>]*>/gi,tag=>tag.replace(/\s(?:action|method|onsubmit|data-preview-form)(?:=(?:"[^"]*"|'[^']*'|[^\s>]+))?/gi,'').replace(/>$/,' action="https://formspree.io/f/mnpvnprk" method="POST">'));
      html=html.replace(/form-action 'self'(?! https:\/\/formspree\.io)/g,"form-action 'self' https://formspree.io");
      console.log('Contact form routing: '+relative(file)+' forms='+ (html.match(/<form\b/g)||[]).length);
    }
    fs.writeFileSync(file,html);
  }
  fs.appendFileSync(path.join(root,'assets/kernprojekt-brand.css'),'\n.kernprojekt-header-name{font-family:Manrope,Inter,system-ui,sans-serif;font-weight:800;font-size:26px;letter-spacing:-.055em;line-height:1;color:inherit;white-space:nowrap;margin-left:8px}header a:has(>.kernprojekt-header-name){display:inline-flex;align-items:center;text-decoration:none}@media(max-width:600px){.kernprojekt-header-name{font-size:21px}}\n');
}

 // Remove retired German sections from the published site.
{
 const retired = n => /^(?:de\/)?(?:ueber-uns|branchen|loesungen|systeme)\.html$/i.test(n) || /^de\/(?:branchen|loesungen|systeme)\//i.test(n) && n !== 'de/systeme/video-tuerme.html';
 for(const file of list(root)) if(retired(relative(file))) fs.unlinkSync(file);
 for(const file of list(root)){
   if(!/\.(html|xml)$/i.test(file)) continue;
   const name=relative(file);
   let html=fs.readFileSync(file,'utf8');
   const resolveLink = href => {try{return new URL(href,'https://kernprojekt.ch/'+name).pathname.replace(/^\//,'');}catch{return '';}};
   html=html.replace(/<a\b[^>]*\bhref=(["'])(.*?)\1[^>]*>[\s\S]*?<\/a>/gi,(tag,q,href)=>{
     const target=resolveLink(href);
     if(target==='de/systeme.html') return tag.replace(/\bhref=(["'])(.*?)\1/i,'href="'+from(name,'de/systeme/video-tuerme.html')+'"').replace(/>Systeme</g,'>Video-Türme<');
     return retired(target)?'':tag;
   });
   if(file.endsWith('.xml')) html=html.replace(/<url\b[^>]*>[\s\S]*?<\/url>/gi,tag=>{const m=tag.match(/<loc>(.*?)<\/loc>/i);return m&&retired(resolveLink(m[1]))?'':tag;});
   fs.writeFileSync(file,html);
 }
 assert.ok(fs.existsSync(path.join(root,'de/systeme/video-tuerme.html')));
 console.log('Retired German sections removed; video towers retained.');
}

 // Replace the navigation pseudo-element brand graphic.
 fs.appendFileSync(path.join(root,'assets/kernprojekt-brand.css'), '\n#hd > div > nav > a.mhas::before{content:""!important;background:currentColor!important;mask:url("kernprojekt-logo.svg") center/contain no-repeat!important;-webkit-mask:url("kernprojekt-logo.svg") center/contain no-repeat!important;border:0!important;border-radius:0!important;box-shadow:none!important}\n');

 // Replace complete inline SVG marks containing the verified legacy path.
{
 let count=0;
 for(const file of list(root)){
   if(!/\.(html|svg|js)$/i.test(file)) continue;
   const before=fs.readFileSync(file,'utf8');
   const after=before.replace(/<svg\b[^>]*>(?:(?!<\/?svg\b)[\s\S])*<\/svg>/gi,svg=>{
     if(!/M16\.9\s+1\.6\s*L20\.7\s+7\.1\s+12\.7\s+22\.4\s*H6\.7\s*Z/i.test(svg)) return svg;
     count++;
     const opening=svg.match(/^<svg\b[^>]*>/i)[0].replace(/\sviewBox=(["']).*?\1/i,'').replace(/>$/,' viewBox="0 0 104 84">');
     return opening+'<path fill="currentColor" d="M0 0H35V9L0 47ZM0 71L68 0H104L67 39L104 84H68L31 42V84H0Z"/></svg>';
   });
   if(after!==before) fs.writeFileSync(file,after);
 }
 console.log('Verified legacy inline SVG marks replaced: '+count);
}

 // Remove inherited customer reference carousels, across all locales.
{
 let count=0;
 for(const file of list(root)){
   if(!file.endsWith('.html')) continue;
   const before=fs.readFileSync(file,'utf8');
   let after=before.replace(/<section\b[^>]*>(?:(?!<\/?section\b)[\s\S])*<\/section>/gi,section=>{
     if(!/<div\b[^>]*class="[^"]*\btrack\b[^"]*"[^>]*>/i.test(section)||! /\/logos2\//i.test(section)) return section;
     count++;return '';
   });
   after=after.replace(/<div\b[^>]*class="[^"]*\btrack\b[^"]*"[^>]*>\s*(?:<img\b[^>]*>\s*)+<\/div>/gi,tag=>{if(!/\/logos2\//i.test(tag))return tag;count++;return '';});
   after=after.replace(/<img\b[^>]*\bsrc=["'][^"']*\/logos2\/[^"']*["'][^>]*>/gi,()=>{count++;return '';});
   if(after!==before)fs.writeFileSync(file,after);
 }
 console.log('Inherited reference sections and images removed: '+count);
}

 // Restore a compact desktop navigation using only surviving German destinations.
{
 for(const file of list(root)){
  const name=relative(file);
  if(!/^de\/.*\.html$/.test(name))continue;
  let html=fs.readFileSync(file,'utf8');
  const links=[['de/index.html','Home'],['de/systeme/video-tuerme.html','Video-Türme'],['de/kontakt.html','Kontakt']].filter(([target])=>fs.existsSync(path.join(root,target)));
  const nav='<nav class="kp-restored-nav" aria-label="Hauptnavigation">'+links.map(([target,label])=>'<a href="'+from(name,target)+'"'+(name===target?' aria-current="page"':'')+'>'+label+'</a>').join('')+'</nav>';
  html=html.replace(/(<(?:header|div)\b[^>]*\bid="hd"[^>]*>[\s\S]*?)<nav\b([^>]*)>[\s\S]*?<\/nav>/i,(_,prefix,attrs)=>prefix+'<nav'+attrs+'>'+links.map(([target,label])=>'<a href="'+from(name,target)+'"'+(name===target?' class="on"':'')+'>'+label+'</a>').join(" ")+'</nav>');
  fs.writeFileSync(file,html);
 }
 fs.appendFileSync(path.join(root,'assets/kernprojekt-brand.css'),'\n@media(min-width:900px){#hd .kp-restored-nav{display:flex!important;align-items:center;justify-content:center;gap:28px;flex:1;visibility:visible!important;opacity:1!important}#hd .kp-restored-nav a{display:inline-flex!important;white-space:nowrap;color:inherit;text-decoration:none;font-size:15px}#hd .kp-restored-nav a[aria-current="page"]{font-weight:800}}@media(max-width:899px){#hd .kp-restored-nav{display:none!important}}\n');
}

 // Simplify German footer to the same surviving destinations as the header.
{
 for(const file of list(root)){
  const name=relative(file);
  if(!/^de\/.*\.html$/.test(name))continue;
  let html=fs.readFileSync(file,'utf8');
  const link=(target,label)=>fs.existsSync(path.join(root,target))?'<a href="'+from(name,target)+'">'+label+'</a>':'';
  const main=[['de/index.html','Home'],['de/systeme/video-tuerme.html','Video-Türme'],['de/kontakt.html','Kontakt'],['de/konfigurator.html','Offerte anfragen']].map(x=>link(...x)).join('');
  const legal=[['de/datenschutz.html','Datenschutz'],['de/impressum.html','Impressum'],['de/agb.html','AGB']].map(x=>link(...x)).join('');
  html=html.replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi,'<footer class="kp-clean-footer"><div class="kp-footer-main"><a class="kp-footer-brand" href="'+from(name,'de/index.html')+'"><img src="'+from(name,'assets/kernprojekt-logo.svg')+'" alt="" width="34" height="28">Kernprojekt</a><nav aria-label="Footer">'+main+'</nav></div><div class="kp-footer-bottom"><span>© 2026 Kernprojekt · Alle Rechte vorbehalten</span><nav aria-label="Rechtliches">'+legal+'</nav><a href="#">Nach oben ↑</a></div></footer>');
  fs.writeFileSync(file,html);
 }
 fs.appendFileSync(path.join(root,'assets/kernprojekt-brand.css'),'\nfooter.kp-clean-footer{background:#fff;color:#171b19;padding:40px 5% 20px;border-top:1px solid #eee;min-height:0} .kp-footer-main,.kp-footer-bottom{display:flex;align-items:center;justify-content:space-between;gap:24px;flex-wrap:wrap;max-width:1400px;margin:auto}.kp-clean-footer nav{display:flex!important;flex-wrap:wrap;gap:24px}.kp-clean-footer a{color:inherit;text-decoration:none}.kp-clean-footer a::before,.kp-clean-footer a::after{content:none!important}.kp-footer-brand{display:inline-flex;align-items:center;gap:8px;font:800 26px Manrope,system-ui,sans-serif;letter-spacing:-.05em}.kp-footer-bottom{border-top:1px solid #eee;margin-top:30px;padding-top:20px;font-size:13px;color:#666}@media(max-width:600px){.kp-footer-main,.kp-footer-bottom{align-items:flex-start;flex-direction:column;gap:18px}.kp-clean-footer nav{gap:16px}}\n');
}

 // Enforce original header spacing, including pages with different inline CSS.
{
 for(const file of list(root)){
  const name=relative(file);if(!/^de\/.*\.html$/.test(name))continue;
  let html=fs.readFileSync(file,'utf8');
  const links=[['de/index.html','Home'],['de/systeme/video-tuerme.html','Video-Türme'],['de/plattform.html','Plattform'],['de/preise.html','Preise'],['de/kontakt.html','Kontakt']].filter(([target])=>fs.existsSync(path.join(root,target)));
  html=html.replace(/<header\b[^>]*\bid="hd"[^>]*>[\s\S]*?<\/header>/i,h=>h.replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/i,'<nav class="nav-links kp-main-nav" aria-label="Hauptnavigation">'+links.map(([target,label])=>'<a href="'+from(name,target)+'"'+(name===target?' class="on" aria-current="page"':'')+'>'+label+'</a>').join(' ')+'</nav>'));
  html=html.replace(/<\/head>/i,'<style>#hd .nav{display:flex;align-items:center;gap:12px}#hd .logo{display:inline-flex;align-items:center;flex-shrink:0}#hd .logo img{transform:none}#hd .nav-cta{margin-left:auto;flex-shrink:0}#hd .kp-main-nav a{padding:9px 10px;border-radius:8px;font-size:16px;font-weight:500;white-space:nowrap;text-decoration:none;display:inline-flex;align-items:center}#hd .kp-main-nav a::before{content:none!important}@media(min-width:1100px){#hd .kp-main-nav{display:flex!important;gap:2px;margin:0 auto;align-items:center;justify-content:center;flex:1}#hd .burger{display:none!important}}@media(max-width:1099px){#hd .kp-main-nav{display:none!important}#hd .burger{display:inline-flex!important}}</style></head>');
  fs.writeFileSync(file,html);
 }
}
