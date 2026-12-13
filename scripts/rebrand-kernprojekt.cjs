const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const os = require('node:os');

const root = path.resolve(process.argv[2] || '_site');
const formspree = 'https://formspree.io/f/mnpvnprk';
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
  fs.appendFileSync(path.join(root, 'assets/kernprojekt-brand.css'), '\n.kernprojekt-symbol{display:inline-block;width:34px;height:28px;object-fit:contain;vertical-align:middle}.kernprojekt-badge-symbol{display:inline-block;width:14px;height:14px;object-fit:contain;vertical-align:middle}\n');
  console.log('K logo installed; HTML pages processed: ' + count);
}

 
 // Restore the name beside the header symbol and connect contact preview forms.
{
  for(const file of list(root)){
    if(!file.endsWith('.html')) continue;
    let html=fs.readFileSync(file,'utf8');
    html=html.replace(/<header\b[\s\S]*?<\/header>/gi, header=>header.replace(/(<img\b[^>]*class="kernprojekt-symbol"[^>]*>)/i,'$1<span class="kernprojekt-header-name">Kernprojekt</span>'));
    if(/^(de\/kontakt|(?:en|fr|it)\/contact|it\/contatto)\.html$/.test(relative(file))){
      html=html.replace(/<script\b[^>]*>[^<]*data-preview-form[\s\S]*?<\/script>/gi,'');
      html=html.replace(/<form\b[^>]*>/gi,tag=>tag.replace(/\s(?:action|method|onsubmit|data-preview-form)(?:=(?:"[^"]*"|'[^']*'|[^\s>]+))?/gi,'').replace(/>$/,' action="' + formspree + '" method="POST">'));
      html = html.replace(/(<script\b[^>]*>)\s*\/\* form -> contact\.php \*\/([\s\S]*?)(<\/script>)/gi,
        (_, opening, script, closing) => opening + script
          .replace("headers:{'X-Requested-With':'XMLHttpRequest'}", "headers:{Accept:'application/json'}")
          .replace("return r.json().catch(function(){return{ok:r.ok}})", "if(!r.ok)throw 0;return r.json().catch(function(){return{ok:true}})")
          .replace("if(!j.ok)throw 0;", "if(j.ok===false)throw 0;") + closing);
      html = html.replace(/\bname="company_website"/g, 'name="_gotcha"');
      assert.ok(html.includes('action="' + formspree + '"'), relative(file));
      assert.doesNotMatch(html, /\/\* form -> contact\.php \*\//, relative(file));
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
     if (target === 'de/systeme.html') return tag.replace(/\bhref=(["'])(.*?)\1/i,'href="'+from(name,'de/systeme/video-tuerme.html')+'"').replace(/>Systeme</g,'>Video-Türme<');
     return retired(target)?'':tag;
   });
   if(file.endsWith('.xml')) html=html.replace(/<url\b[^>]*>[\s\S]*?<\/url>/gi,tag=>{const m=tag.match(/<loc>(.*?)<\/loc>/i);return m&&retired(resolveLink(m[1]))?'':tag;});
   fs.writeFileSync(file,html);
 }
 assert.ok(fs.existsSync(path.join(root,'de/systeme/video-tuerme.html')));
 console.log('Retired German sections removed; video towers retained.');
}

// Remove inherited customer references from the export, including their landing
// pages, teaser sections, menus, sitemap and original carousel images.
const referenceRoute = /^(?:(?:de|en|fr|it)\/)?(?:referenzen|references|referenze|case-studies|realisations|progetti)(?:\.html$|\/)/i;
const referenceLogo = /(?:^|\/)logos2\//i;
const anchor = /<a\b[^>]*\bhref=(["'])(.*?)\1[^>]*>[\s\S]*?<\/a>/gi;
const section = /<section\b[^>]*>(?:(?!<\/?section\b)[\s\S])*<\/section>/gi;

function targetOf(href, page) {
  try {
    const url = new URL(href, 'https://kernprojekt.ch/' + page);
    return url.origin === 'https://kernprojekt.ch' ? url.pathname.slice(1) : '';
  } catch {
    return '';
  }
}

for (const file of list(root)) {
  const name = relative(file);
  if (referenceRoute.test(name) || referenceLogo.test(name)) fs.unlinkSync(file);
}

const germanLinks = [
  ['de/index.html', 'Home'],
  ['de/systeme/video-tuerme.html', 'Video-Türme'],
  ['de/plattform.html', 'Plattform'],
  ['de/preise.html', 'Preise'],
  ['de/kontakt.html', 'Kontakt'],
].filter(([target]) => fs.existsSync(path.join(root, target)));

function navLinks(page, mobile) {
  return germanLinks.map(([target, label]) => {
    const active = page === target;
    const classes = [mobile && 'item', active && 'on'].filter(Boolean).join(' ');
    return '<a href="' + from(page, target) + '"' +
      (classes ? ' class="' + classes + '"' : '') +
      (active ? ' aria-current="page"' : '') + '>' + label + '</a>';
  }).join('\n    ');
}

function updateGermanLayout(html, page) {
  html = html.replace(/(<header\b[^>]*\bid="hd"[^>]*>[\s\S]*?<nav\b[^>]*>)[\s\S]*?(<\/nav>)/i,
    (_, opening, closing) => opening.replace(/\bclass="nav-links"/, 'class="nav-links kp-main-nav" aria-label="Hauptnavigation"') + '\n    ' + navLinks(page, false) + '\n    ' + closing);
  html = html.replace(/(\bid="mnav"[^>]*>\s*<div class="sheet">\s*<div class="mhead">[\s\S]*?<\/div>)[\s\S]*?(<div class="mrgn")/i,
    (_, head, region) => head.replace(/(<img\b[^>]*\bclass="kernprojekt-symbol"[^>]*>)/, '$1<span class="kernprojekt-header-name">Kernprojekt</span>') +
      '\n    ' + navLinks(page, true) + '\n    ' + region);

  return html.replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi, footer => {
    const column = (title, entries) => '<div class="fcol"><h3>' + title + '</h3><ul>' +
      entries.map(([target, label]) => '<li><a href="' + from(page, target) + '">' + label + '</a></li>').join('') +
      '</ul></div>';
    const brandLink = '<a class="kp-footer-brand" href="' + from(page, 'de/index.html') + '"><img class="kernprojekt-symbol" src="' +
      from(page, 'assets/kernprojekt-logo.svg') + '" alt=""><span class="kernprojekt-header-name">Kernprojekt</span></a>';
    const columns = column('Systeme', germanLinks.slice(1, 2)) +
      column('Angebot', [...germanLinks.slice(2, 4), ['de/konfigurator.html', 'Offerte anfragen']]) +
      column('Kernprojekt', germanLinks.slice(4));
    return footer.replace(/(<footer\b[^>]*>\s*<div class="container">\s*)<div class="fgrid-foot">[\s\S]*?(?=<div class="foot-word"|<div class="container">\s*<div class="fbottom")/i,
      (_, opening) => opening + '<div class="fgrid-foot kp-footer-grid"><div class="fbrand">' +
        brandLink + '</div>' + columns + '</div></div>\n  ');
  });
}

const logo = fs.readFileSync(path.join(root, 'assets/kernprojekt-logo.svg'), 'utf8');
const markViewBox = logo.match(/\bviewBox="([^"]+)"/)[1];
const markPath = logo.match(/<path\b[^>]*\bd="([^"]+)"/)[1];
const legacyMark = /M16\.9\s+1\.6\s*L20\.7\s+7\.1\s+12\.7\s+22\.4\s*H6(?:\.7\s*Z|\.html)|M0\s+71\.8\s*L24\.4\s+71\.8\s+35\.7\s+52\.3\s+48\.1\s+72\.2\s+65\.9\s+40\.6\s*H42\.4/i;
const embeddedSvg = /<svg\b[^>]*>(?:(?!<\/?svg\b)[\s\S])*<\/svg>/gi;
const cssSvgUrl = /url\(\s*(?:"data:image\/svg\+xml,[^"]*"|'data:image\/svg\+xml,[^']*'|data:image\/svg\+xml,[^)]*)\s*\)/gi;
const knownLogoFile = /(?:^|\/)(?:favicon|footer-ground|kernprojekt-horizontal-dark|kernprojekt-mark)(?:[-.][^/]*)?\.svg$/i;

let referenceSections = 0;
let inlineMarks = 0;
let cssMarks = 0;
for (const file of list(root)) {
  const name = relative(file);
  if (!/\.(?:html|xml|svg|css|js)$/i.test(name)) continue;
  const before = fs.readFileSync(file, 'utf8');
  let result = before;
  if (name.endsWith('.html')) {
    result = result.replace(section, block => {
      if (!/\bid="projects"/i.test(block) && !/\/logos2\//i.test(block)) return block;
      referenceSections++;
      return '';
    });
    result = result.replace(/<div\b[^>]*class="[^"]*\btrack\b[^"]*"[^>]*>\s*(?:<img\b[^>]*>\s*)+<\/div>/gi,
      block => /\/logos2\//i.test(block) ? '' : block);
    result = result.replace(/<img\b[^>]*(?:\/logos2\/)[^>]*>/gi, '');
    result = result.replace(anchor, (tag, quote, href) => referenceRoute.test(targetOf(href, name)) ? '' : tag);
    result = result.replace(/<li\b[^>]*>\s*<\/li>/gi, '');
    if (name.startsWith('de/')) result = updateGermanLayout(result, name);
    if (name === 'de/systeme/video-tuerme.html') {
      result = result.replace(/(<div class="crumbs">[\s\S]*?<\/a>\s*\/\s*)<a href="video-tuerme\.html">Video-Türme<\/a>\s*\/\s*/i, '$1');
    }
    const version = process.env.GITHUB_SHA?.slice(0, 10);
    if (version) {
      result = result.replace(/\b(kernprojekt-brand\.css|og-image(?:-[a-z]{2})?\.jpg|(?:gal-(?:office-brand-screens|office-camera-rack|office-display-kernprojekt|office-glass-lab|workshop-bench-cameras)|onboarding-screen|film-2min-de)\.webp|(?:capture-kit-[sml]|sys-(?:live-timelapse|security|access)|sec-(?:fix|panorama|ptz|thermal|psa)|set-(?:bullet|panorama|solar)|platform-dash-de)(?:-640|-960)?\.webp)(?![?\w.])/g, '$1?v=' + version);
    }
    result = result.replace(/(<div\b[^>]*class="foot-word"[^>]*>)\s*<img\b[^>]*>/gi,
      (_, opening) => opening + '<img loading="lazy" decoding="async" src="' + from(name, 'assets/kernprojekt-logo.svg') + '" alt="">');
    if (/^(?:de\/kontakt|(?:en|fr|it)\/contact|it\/contatto)\.html$/.test(name) ||
        Object.entries(pages).some(([locale, page]) => name === locale + '/' + page.quote)) {
      result = result.replace(/(form-action )'(?:none|self)'(?: https:\/\/formspree\.io)?/g, '$1https://formspree.io');
      result = result.replace(/connect-src 'self'(?! https:\/\/formspree\.io)/g, "connect-src 'self' https://formspree.io");
      assert.match(result, /form-action https:\/\/formspree\.io; connect-src 'self' https:\/\/formspree\.io/, name);
    }
    if (Object.entries(pages).some(([locale, page]) => name === locale + '/' + page.quote)) {
      result = result.replace(/(<form\b[^>]*\baction=)(["'])#\2/i, '$1"' + formspree + '"');
      result = result.replace('if(!r.ok||!j.ok)throw 0;', 'if(!r.ok||j.ok===false)throw 0;');
      if (version) {
        result = result.replace(/P\+s\[2\]\+'\.webp|pic\.src=P\+o\[2\]\+'\.webp|\[S\.purpose\|\|'tl'\]\+'\.webp/g,
          src => src + '?v=' + version);
      }
      assert.ok(result.includes('action="' + formspree + '"') && result.includes('fetch("' + formspree + '"'), name);
    }
  } else if (name.endsWith('.xml')) {
    result = result.replace(/<url\b[^>]*>[\s\S]*?<\/url>/gi, block => {
      const location = block.match(/<loc>(.*?)<\/loc>/i);
      return location && referenceRoute.test(targetOf(location[1], name)) ? '' : block;
    });
  }
  if (knownLogoFile.test(name)) result = logo;
  result = result.replace(/<path transform="translate\(4,12\) scale\(\.92\)" d="M0 49\.8109L16\.9102 49\.8107[^"]+"/g,
    () => {
      inlineMarks++;
      return '<path transform="translate(4,18) scale(.404)" d="' + markPath + '"';
    });
  result = result.replace(embeddedSvg, svg => {
    if (!legacyMark.test(svg)) return svg;
    inlineMarks++;
    const opening = svg.match(/^<svg\b[^>]*>/i)[0]
      .replace(/\sviewBox=(["']).*?\1/i, '')
      .replace(/>$/, ' viewBox="' + markViewBox + '">');
    const fill = svg.match(/<path\b[^>]*\bfill=(["'])(.*?)\1/i)?.[2] || 'currentColor';
    return opening + '<path fill="' + fill + '" d="' + markPath + '"/></svg>';
  });
  result = result.replace(cssSvgUrl, url => {
    let decoded;
    try {
      decoded = decodeURIComponent(url);
    } catch {
      return url;
    }
    if (!legacyMark.test(decoded)) return url;
    cssMarks++;
    return 'url("/assets/kernprojekt-logo.svg")';
  });
  if (result !== before) fs.writeFileSync(file, result);
}
console.log('References removed: ' + referenceSections + ' sections. Branding: ' + inlineMarks + ' inline SVGs and ' + cssMarks + ' CSS masks.');

fs.appendFileSync(path.join(root, 'assets/kernprojekt-brand.css'), [
  '',
  '.mnav .mhead a:has(>.kernprojekt-header-name), footer .kp-footer-brand{display:inline-flex;align-items:center}',
  '#hd .logo .kernprojekt-symbol{transform:none}',
  'html[lang^="de"] .lhint{display:none}',
  'footer .kp-footer-brand img{margin:0}',
  'footer .foot-word img{width:min(62vw,560px);opacity:.045}',
  '@media(min-width:1001px){footer .kp-footer-grid{grid-template-columns:1.4fr repeat(3,1fr)}}',
  '@media(min-width:1040px) and (max-width:1279px){#hd .kp-main-nav{display:flex}#hd .kp-main-nav+.nav-cta{margin-left:0;gap:14px}#hd .kp-main-nav+.nav-cta .rgnwrap{display:block}#hd .kp-main-nav+.nav-cta .burger{display:none}}',
  '@media(max-width:420px){#hd .kernprojekt-header-name{font-size:19px;margin-left:6px}#hd .kernprojekt-symbol{width:29px}}',
  '@media(max-width:374px){#hd .nav-cta>.btn{display:none}}',
  '',
].join('\n'));

// The three kit photos have the old badge baked into the rendered camera
// housing. Repair the photographed surface underneath, then place the real
// SVG in the same spot. Generate each existing srcset size from that repair.
const imageTool = spawnSync('magick', ['-version'], { stdio: 'ignore' }).status === 0 ? 'magick' : 'convert';
const image = (...args) => execFileSync(imageTool, args, { encoding: 'utf8' }).trim();
const photoDir = path.join(root, 'assets', 'photos');
const photoBadges = [
  { kit: 's', box: [937, 394, 44, 51], ink: '#484949', tilt: -13 },
  { kit: 'm', box: [1008, 355, 43, 55], ink: '#505252', tilt: -15 },
  { kit: 'l', box: [1020, 350, 44, 55], ink: '#dd2440', tilt: -13 },
];
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'kernprojekt-photos-'));
try {
  const svg = path.join(temp, 'mark.svg');
  const badge = path.join(temp, 'badge.png');
  const repaired = path.join(temp, 'repaired.png');
  const patch = path.join(temp, 'patch.png');
  const mask = path.join(temp, 'mask.png');
  const maskedPatch = path.join(temp, 'masked-patch.png');
  const writeMark = (ink) => fs.writeFileSync(svg, logo.replace('fill="#000"', 'fill="' + ink + '"')
    .replace('<svg ', '<svg width="104" height="84" '));

  function replacePhotoBadge(source, output, [x, y, width, height], ink, tilt, markWidth, darkInkOnly = false) {
    const patchSize = width + 'x' + height;
    let surface = patch;
    if (darkInkOnly) {
      const column = x => '1x' + height + '+' + x + '+' + y;
      image('(', source, '-crop', column(x - 1), '+repage', ')',
        '(', source, '-crop', column(x + width), '+repage', ')',
        '+append', '-filter', 'Triangle', '-resize', patchSize + '!', patch);
      image(source, '-crop', patchSize + '+' + x + '+' + y, '+repage',
        '-colorspace', 'gray', '-threshold', '81%', '-negate', '-morphology', 'Dilate', 'Disk:3',
        '-blur', '0x0.6', mask);
      image(patch, mask, '-alpha', 'off', '-compose', 'CopyOpacity', '-composite', maskedPatch);
      surface = maskedPatch;
    } else {
      const row = y => width + 'x1+' + x + '+' + y;
      image('(', source, '-crop', row(y - 1), '+repage', ')',
        '(', source, '-crop', row(y + height), '+repage', ')',
        '-append', '-filter', 'Triangle', '-resize', patchSize + '!', patch);
    }
    writeMark(ink);
    image('-background', 'none', svg, '-resize', markWidth + 'x', '-rotate', String(tilt), '+repage', badge);
    const [badgeWidth, badgeHeight] = image(badge, '-format', '%w %h', 'info:').split(' ').map(Number);
    const offset = (left, top) => '+' + left + '+' + top;
    image(source, surface, '-geometry', offset(x, y), '-composite',
      badge, '-geometry', offset(x + Math.round((width - badgeWidth) / 2), y + Math.round((height - badgeHeight) / 2)),
      '-composite', output);
  }

  writeMark('#000');
  for (const [name, size] of [['assets/apple-touch-icon.png', 180], ['assets/favicon-192.png', 192], ['favicon.ico', 48]]) {
    const destination = path.join(root, name);
    if (!fs.existsSync(destination)) continue;
    image('-background', 'none', svg, '-resize', Math.round(size * .76) + 'x', '-gravity', 'center',
      '-extent', size + 'x' + size, destination);
  }

  const previews = list(path.join(root, 'assets')).filter(file => /^og-image(?:-[a-z]{2})?\.(?:jpe?g|png|webp)$/i.test(path.basename(file)));
  for (const preview of previews) {
    const size = image(preview, '-format', '%wx%h', 'info:');
    const background = image(preview, '-format', '%[pixel:p{0,0}]', 'info:');
    const width = Math.round(Number(size.split('x')[0]) * 0.28);
    writeMark('#fff');
    image('-background', 'none', svg, '-resize', width + 'x', badge);
    image('-size', size, 'xc:' + background, badge, '-gravity', 'center', '-composite', '-quality', '92', preview);
  }
  console.log('Rebranded ' + previews.length + ' social preview images.');
  const galleryPhotos = [
    ['gal-office-brand-screens', [
      [[161, 96, 36, 38], '#e85676', -10, 21],
      [[160, 219, 36, 36], '#e85676', 0, 21],
      [[243, 251, 23, 14], '#aa4b5e', 0, 12],
    ]],
    ['gal-office-display-kernprojekt', [
      [[177, 110, 73, 49], '#e76f8e', 0, 34],
    ]],
    ['gal-office-glass-lab', [
      [[67, 159, 15, 17], '#e4eaff', 0, 11],
    ]],
    ['gal-office-camera-rack', [
      [[170, 287, 41, 46], '#e4eaff', 0, 32],
    ]],
    ['gal-workshop-bench-cameras', [
      [[108, 161, 15, 8], '#d3d5f7', 0, 7],
      [[177, 155, 17, 8], '#d3d5f7', 0, 7],
      [[238, 154, 14, 8], '#d3d5f7', 0, 7],
    ]],
  ];
  for (const [name, badges] of galleryPhotos) {
    const destination = path.join(photoDir, name + '.webp');
    if (!fs.existsSync(destination)) continue;
    assert.equal(image(destination, '-format', '%wx%h', 'info:'), '520x347', name);
    let source = destination;
    for (const [index, [box, ink, tilt, width]] of badges.entries()) {
      const output = path.join(temp, 'gallery-' + index + '.png');
      replacePhotoBadge(source, output, box, ink, tilt, width);
      source = output;
    }
    image(source, '-quality', '93', destination);
  }

  const onboarding = path.join(photoDir, 'onboarding-screen.webp');
  assert.equal(image(onboarding, '-format', '%wx%h', 'info:'), '554x415');
  replacePhotoBadge(onboarding, repaired, [171, 135, 92, 61], '#e76f8e', 0, 43);
  image(repaired, '-quality', '93', onboarding);

  const poster = path.join(photoDir, 'film-2min-de.webp');
  assert.equal(image(poster, '-format', '%wx%h', 'info:'), '1280x720');
  let posterSource = poster;
  const posterMarks = [
    [112, 141], [260, 141], [389, 141], [514, 141], [673, 141], [843, 141], [1010, 141],
    [257, 177], [466, 177], [568, 177], [754, 177], [935, 177],
    [79, 281], [461, 301], [870, 299],
  ];
  for (const [index, [x, y]] of posterMarks.entries()) {
    const output = path.join(temp, 'poster-' + index % 2 + '.png');
    replacePhotoBadge(posterSource, output, [x - 7, y - 7, 14, 15], '#c82d46', 0, 10);
    posterSource = output;
  }
  const posterBackground = image(poster, '-format', '%[pixel:p{530,34}]', 'info:');
  image(posterSource, '-fill', posterBackground, '-draw', 'rectangle 545,23 734,43', '-font',
    'DejaVu-Sans-Bold', '-pointsize', '15', '-kerning', '1.1', '-fill', '#c52f47',
    '-gravity', 'north', '-annotate', '+0+24', 'KERNPROJEKT PLATTFORM', '-quality', '94', poster);

  function writePhotoVariants(name) {
    for (const variant of ['', '-640', '-960']) {
      const destination = path.join(photoDir, name + variant + '.webp');
      if (!fs.existsSync(destination)) continue;
      const size = image(destination, '-format', '%wx%h', 'info:');
      image(repaired, '-resize', size + '!', '-quality', '90', destination);
    }
  }
  for (const { kit, box, ink, tilt } of photoBadges) {
    const name = 'capture-kit-' + kit;
    const original = path.join(photoDir, name + '.webp');
    assert.equal(image(original, '-format', '%wx%h', 'info:'), '1100x688', name);
    replacePhotoBadge(original, repaired, box, ink, tilt, box[2] - 9);
    writePhotoVariants(name);
  }

  for (const [name, box] of [
    ['sys-live-timelapse', [650, 546, 157, 52]],
    ['sys-security', [703, 519, 156, 53]],
    ['sys-access', [650, 546, 157, 52]],
    ['sec-fix', [697, 518, 156, 55]],
    ['sec-panorama', [682, 553, 159, 58]],
    ['sec-ptz', [660, 518, 157, 55]],
    ['sec-thermal', [703, 519, 156, 53]],
    ['sec-psa', [650, 532, 160, 55]],
  ]) {
    const original = path.join(photoDir, name + '.webp');
    assert.equal(image(original, '-format', '%wx%h', 'info:'), '1280x800', name);
    replacePhotoBadge(original, repaired, box, '#626262', 4, 41, true);
    writePhotoVariants(name);
  }

  for (const [name, size, box, ink, tilt, width, darkInkOnly] of [
    ['set-bullet', '1280x800', [480, 589, 155, 48], '#626262', -4, 41, true],
    ['set-panorama', '1280x800', [430, 573, 157, 44], '#626262', -4, 41, true],
    ['set-solar', '645x616', [195, 553, 41, 43], '#626262', 0, 27, true],
    ['platform-dash-de', '1280x875', [21, 28, 22, 22], '#fff', 0, 16, false],
  ]) {
    const original = path.join(photoDir, name + '.webp');
    assert.equal(image(original, '-format', '%wx%h', 'info:'), size, name);
    replacePhotoBadge(original, repaired, box, ink, tilt, width, darkInkOnly);
    writePhotoVariants(name);
  }

} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
console.log('Rebranded camera and configurator photos and their responsive variants.');
