// Fill these in, then redeploy. Blank values stay hidden.
const CONTACT_EMAIL = '';
const CONTACT_WHATSAPP = ''; // international format, digits only, e.g. 2348012345678
document.querySelectorAll('.contact').forEach(box => {
  const add = (text, href) => { const a = document.createElement('a'); a.textContent = text; a.href = href; box.append(a, ' '); };
  if (CONTACT_EMAIL) add('Email us', 'mailto:' + CONTACT_EMAIL);
  if (CONTACT_WHATSAPP) add('WhatsApp us', 'https://wa.me/' + CONTACT_WHATSAPP);
});
