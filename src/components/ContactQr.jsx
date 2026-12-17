import { useEffect, useState } from 'react';

// Only a PNG/JPEG/WebP data URL is shown, so nothing else can be injected as the image.
const SAFE_IMAGE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Embedded frames often block the clipboard API: fall back to a hidden field.
    try {
      const field = document.createElement('textarea');
      field.value = text;
      field.setAttribute('readonly', '');
      field.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
      document.body.appendChild(field);
      field.select();
      const ok = document.execCommand('copy');
      field.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

/** The owner's contact form as a QR code, with its name and a Copy link button. */
export default function ContactQr({ form, apiBaseUrl }) {
  const [state, setState] = useState({ status: 'loading', qr: '', title: form.title });
  const [copied, setCopied] = useState('');

  useEffect(() => {
    let active = true;
    setState({ status: 'loading', qr: '', title: form.title });
    fetch(`${apiBaseUrl}/api/forms/${encodeURIComponent(form.id)}/`)
      .then(response => (response.ok ? response.json() : Promise.reject(new Error('form'))))
      .then(data => {
        if (!active) return;
        const qr = data?.form?.qr_code_base64 || '';
        setState(SAFE_IMAGE.test(qr)
          ? { status: 'ready', qr, title: form.title }
          : { status: 'error', qr: '', title: form.title });
      })
      .catch(() => active && setState({ status: 'error', qr: '', title: form.title }));
    return () => { active = false; };
  }, [apiBaseUrl, form.id, form.title]);

  const copy = async () => {
    setCopied((await copyText(form.url)) ? 'Link copied' : 'Press Ctrl+C to copy');
    setTimeout(() => setCopied(''), 1800);
  };

  return (
    <div className="flex flex-col items-center gap-3 px-6 py-6 text-center text-[#0b1d51]">
      <h2 className="text-[20px] font-extrabold leading-tight">{state.title}</h2>
      <p className="text-sm text-gray-600">Scan with your phone to share your contact details.</p>
      {state.status === 'loading' && <p role="status" className="py-16 text-sm text-gray-600">Loading QR code…</p>}
      {state.status === 'error' && (
        <p role="alert" className="py-10 text-sm text-gray-700">
          The QR code couldn’t be loaded. You can still{' '}
          <a href={form.url} target="_blank" rel="noopener noreferrer" className="font-semibold underline">open the form</a>.
        </p>
      )}
      {state.status === 'ready' && (
        <div className="rounded-2xl border border-[#dbe7fa] bg-white p-3 shadow-md">
          <img src={state.qr} alt={`QR code for ${state.title}`} width="200" height="200" className="block h-[200px] w-[200px]" />
        </div>
      )}
      <a href={form.url} target="_blank" rel="noopener noreferrer" className="max-w-full truncate text-xs text-[#1d4fd7] underline">{form.url}</a>
      <button
        type="button"
        onClick={copy}
        className="h-10 rounded-full bg-[#0a3fa8] px-6 text-sm font-bold text-white shadow-md transition hover:brightness-125 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0875e8]"
      >
        {copied || 'Copy link'}
      </button>
    </div>
  );
}
