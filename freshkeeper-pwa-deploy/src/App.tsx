
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Camera, CameraOff, Image as ImageIcon, Plus, Search, Trash2, ScanText, Refrigerator, CookingPot, CalendarClock, Lightbulb, QrCode, Upload, Link2 } from 'lucide-react'

type Area = 'Fridge' | 'Freezer' | 'Pantry' | 'Kitchen';
type InventoryItem = {
  id: string;
  name: string;
  quantity: number;
  unit?: string;
  area: Area;
  expiry?: string;
  tags?: string[];
  imageDataUrl?: string;
  createdAt: string;
};

const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
const daysUntil = (iso?: string) => iso ? Math.ceil((new Date(iso).getTime()-Date.now())/86400000) : undefined;
const prettyDate = (iso?: string) => iso ? new Date(iso).toLocaleDateString() : '';

// minimal IndexedDB
const DB_NAME = 'freshkeeper-db';
const STORE = 'items';
const setupDB = () => new Promise<IDBDatabase>((resolve, reject) => {
  const req = indexedDB.open(DB_NAME, 1);
  req.onupgradeneeded = () => {
    const db = req.result;
    if (!db.objectStoreNames.contains(STORE)) {
      db.createObjectStore(STORE, { keyPath: 'id' });
    }
  };
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});
const dbPut = async (val: InventoryItem) => {
  const db = await setupDB();
  await new Promise<void>((res, rej) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(val);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}
const dbGetAll = async (): Promise<InventoryItem[]> => {
  const db = await setupDB();
  return new Promise((res, rej) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => res(req.result as InventoryItem[]);
    req.onerror = () => rej(req.error);
  });
}
const dbDelete = async (id: string) => {
  const db = await setupDB();
  await new Promise<void>((res, rej) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

const parseReceiptText = (raw: string) => {
  const lines = raw.split(/\r?\n|\s{2,}/).map(l=>l.trim()).filter(Boolean).slice(0,150);
  const items: Partial<InventoryItem>[] = [];
  for (const line of lines) {
    if (/subtotal|total|tax|change|visa|amex|master|debit|cash/i.test(line)) continue;
    const qtyMatch = line.match(/(\d+)(?:\s*x|x\s*|\s+lb|\s+lbs|\s+ct|\s+pk|\s+pcs)?/i);
    const qty = qtyMatch ? parseInt(qtyMatch[1],10) : 1;
    const name = line.replace(/\$?\d+[\.,]?\d{0,2}$/g,'').replace(/\s{2,}/g,' ').trim();
    if (name && name.length>1) items.push({ name, quantity: isFinite(qty)?qty:1 });
  }
  return items.slice(0,50);
}

const buildRecipeSearches = (ingredients: string[]) => {
  const q = encodeURIComponent(ingredients.join(' '));
  return {
    nyt: `https://www.google.com/search?q=site:cooking.nytimes.com+${q}`,
    ba: `https://www.google.com/search?q=site:bonappetit.com+${q}`,
  }
}

const useTesseract = () => {
  const [T, setT] = useState<any>(null);
  useEffect(()=>{ (async()=>{ const m = await import('tesseract.js'); setT(m); })(); },[]);
  return T;
}
const useZXing = () => {
  const [ZX, setZX] = useState<any>(null);
  useEffect(()=>{ (async()=>{ const m = await import('@zxing/browser'); setZX(m); })(); },[]);
  return ZX;
}

const Button = ({children, className='', ...rest}: any) => (
  <button className={`px-3 py-2 rounded-xl border bg-white hover:bg-slate-50 active:scale-[.99] transition ${className}`} {...rest}>{children}</button>
)
const Card = ({children, className=''}: any) => (
  <div className={`rounded-2xl border bg-white ${className}`}>{children}</div>
)
const Input = (props: any) => <input {...props} className={`px-3 py-2 rounded-xl border w-full ${props.className||''}`} />

function PrettyHeader(){
  return (
    <div className="relative overflow-hidden rounded-3xl p-6 md:p-10 bg-gradient-to-br from-emerald-200 via-teal-100 to-cyan-100 border">
      <motion.div initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} transition={{duration:.6}}>
        <div className="flex items-center gap-3 mb-2">
          <svg width="24" height="24" viewBox="0 0 24 24"><path fill="currentColor" d="M4 3h16v4H4zm3 6h10v12H7z"/></svg>
          <h1 className="text-2xl md:text-3xl font-bold">FreshKeeper</h1>
        </div>
        <p className="text-slate-600 max-w-2xl">A calm, delightful home for your kitchen, fridge, freezer, and pantry. Scan receipts, snap products, and get recipe ideas from your actual ingredients.</p>
      </motion.div>
      <div className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-emerald-200 blur-3xl opacity-60" />
      <div className="pointer-events-none absolute -bottom-24 -left-10 h-64 w-64 rounded-full bg-cyan-200 blur-3xl opacity-60" />
    </div>
  )
}

function InventoryList({items, onDelete}:{items:InventoryItem[], onDelete:(id:string)=>void}){
  const grouped = useMemo(()=>{
    const g: Record<string, InventoryItem[]> = {};
    for (const it of items) (g[it.area] ||= []).push(it);
    return g;
  },[items]);
  const icon = (area: Area) => area==='Fridge'?<Refrigerator className="w-4 h-4"/>:area==='Freezer'?<span>❄️</span>:area==='Pantry'?<CookingPot className="w-4 h-4"/>:<span>🍽️</span>;
  return (
    <div className="space-y-6">
      {Object.entries(grouped).length===0 && (
        <div className="text-center py-16 opacity-70">No items yet — try scanning a receipt or adding manually.</div>
      )}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {Object.entries(grouped).map(([area, arr]) => (
          <Card key={area}>
            <div className="p-4 border-b bg-slate-50 flex items-center justify-between">
              <div className="flex items-center gap-2">
                {icon(area as Area)}
                <h4 className="font-semibold">{area}</h4>
              </div>
              <span className="text-xs px-2 py-1 rounded-full border">{arr.length} items</span>
            </div>
            <ul>
              {arr.map((it)=> (
                <li key={it.id} className="p-4 flex items-center gap-3 border-b last:border-b-0">
                  {it.imageDataUrl ? (
                    <img src={it.imageDataUrl} className="h-12 w-12 rounded-lg object-cover border" />
                  ) : (
                    <div className="h-12 w-12 rounded-lg bg-slate-100 grid place-items-center border"><ImageIcon className="w-5 h-5 opacity-60"/></div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="font-medium truncate">{it.name}</div>
                    <div className="text-xs text-slate-500 flex gap-3">
                      <span>Qty {it.quantity} {it.unit||''}</span>
                      {it.expiry && <span className={`${(daysUntil(it.expiry)||99)<=3?'text-red-600':''} flex items-center gap-1`}><CalendarClock className="w-3 h-3"/>{prettyDate(it.expiry)} ({daysUntil(it.expiry)}d)</span>}
                    </div>
                  </div>
                  <button onClick={()=>onDelete(it.id)} className="p-2 hover:bg-slate-50 rounded-lg"><Trash2 className="w-4 h-4"/></button>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </div>
  )
}

function useInventory(){
  const [items, setItems] = useState<InventoryItem[]>([]);
  useEffect(()=>{ dbGetAll().then(all => setItems(all.sort((a,b)=>new Date(b.createdAt).getTime()-new Date(a.createdAt).getTime()))) },[]);
  const add = async (i: Omit<InventoryItem,'id'|'createdAt'>) => {
    const item: InventoryItem = {...i, id: uid(), createdAt: new Date().toISOString()};
    setItems(prev=>[item, ...prev]); await dbPut(item);
  }
  const remove = async (id: string) => { setItems(prev => prev.filter(x=>x.id!==id)); await dbDelete(id); }
  const bulkAdd = async (arr: Partial<InventoryItem>[], defaults: Partial<InventoryItem>) => {
    for (const p of arr) {
      if (!p.name) continue;
      const item: InventoryItem = { id: uid(), name: p.name!, quantity: p.quantity??1, unit: p.unit, area: (defaults.area as Area)??'Pantry', expiry: defaults.expiry, imageDataUrl: (p as any).imageDataUrl, createdAt: new Date().toISOString() };
      setItems(prev=>[item, ...prev]); await dbPut(item);
    }
  }
  return { items, add, remove, bulkAdd };
}

function ReceiptScanner({onParsed}:{onParsed:(items: Partial<InventoryItem>[])=>void}){
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [streaming, setStreaming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('Idle');
  const T = useTesseract();

  const start = async () => {
    try{
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      if (videoRef.current){ videoRef.current.srcObject = s; await videoRef.current.play(); setStreaming(true); }
    } catch(e){ console.error(e); }
  }
  const stop = () => {
    const tracks = (videoRef.current?.srcObject as MediaStream|undefined)?.getTracks(); tracks?.forEach(t=>t.stop());
    if (videoRef.current) videoRef.current.srcObject = null; setStreaming(false);
  }
  const snapAndOCR = async () => {
    if (!T) return;
    setBusy(True); setStatus('Capturing...');
    const v = videoRef.current!; const c = canvasRef.current!;
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d')!.drawImage(v,0,0);
    const dataUrl = c.toDataURL('image/png');
    setStatus('Running OCR...');
    try{
      const { data } = await T.recognize(dataUrl, 'eng', { logger: (m:any) => setStatus(m.status || 'OCR...') });
      onParsed(parseReceiptText(data.text || ''));
    } catch(err){ console.error(err); } finally { setBusy(false); }
  }
  const onUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!T) return;
    const f = e.target.files?.[0]; if(!f) return;
    setBusy(true); setStatus('Loading image...');
    const reader = new FileReader();
    reader.onload = async () => {
      try{
        setStatus('Running OCR...');
        const { data } = await T.recognize(reader.result as string, 'eng');
        onParsed(parseReceiptText(data.text || ''));
      } catch(err){ console.error(err); } finally { setBusy(false); }
    };
    reader.readAsDataURL(f);
  }
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        {!streaming ? <Button onClick={start}><Camera className="inline w-4 h-4 mr-2"/>Start Camera</Button> : <Button className="border-red-300 bg-red-50" onClick={stop}><CameraOff className="inline w-4 h-4 mr-2"/>Stop</Button>}
        <label className="px-3 py-2 rounded-xl border bg-white hover:bg-slate-50 cursor-pointer flex items-center gap-2">
          <Upload className="w-4 h-4"/> Upload Receipt
          <input type="file" accept="image/*" className="hidden" onChange={onUpload} />
        </label>
      </div>
      <div className="grid md:grid-cols-2 gap-3">
        <div className="relative aspect-video rounded-xl overflow-hidden border bg-black/80">
          <video ref={videoRef} className="w-full h-full object-contain" />
        </div>
        <div className="space-y-2">
          <Button disabled={!streaming || busy || !T} onClick={snapAndOCR} className="w-full"><ScanText className="w-4 h-4 mr-2"/>Extract Items</Button>
          <div className="text-xs text-slate-500">{T ? status : 'Loading OCR engine...'}</div>
          <canvas ref={canvasRef} className="hidden" />
        </div>
      </div>
    </div>
  )
}

function ProductScanner({onDetected}:{onDetected:(name:string, imageDataUrl?:string)=>void}){
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [streaming, setStreaming] = useState(false);
  const [status, setStatus] = useState('Idle');
  const ZX = useZXing();
  const T = useTesseract();
  const codeReaderRef = useRef<any>(null);

  const start = async () => {
    try{
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      if (videoRef.current){ videoRef.current.srcObject = s; await videoRef.current.play(); setStreaming(true); }
      if (ZX && videoRef.current){
        setStatus('Scanning for barcodes...');
        const reader = new ZX.CodeReader();
        codeReaderRef.current = reader;
        // ZX decode helper
        reader.decodeFromVideoDevice(null, videoRef.current, (res:any, err:any) => { if(res?.text){ setStatus(`Barcode: ${res.text}`); } });
      }
    } catch(e){ console.error(e); setStatus('Camera unavailable'); }
  }
  const stop = () => {
    const tracks = (videoRef.current?.srcObject as MediaStream|undefined)?.getTracks(); tracks?.forEach(t=>t.stop());
    if (videoRef.current) videoRef.current.srcObject = null; try{ codeReaderRef.current?.reset(); }catch{}
    setStreaming(false);
  }
  const snapAndDetect = async () => {
    const v = videoRef.current!; const c = canvasRef.current!;
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d')!.drawImage(v,0,0);
    const dataUrl = c.toDataURL('image/png');
    if (T){
      setStatus('Running OCR on product...');
      try{
        const { data } = await T.recognize(dataUrl, 'eng');
        const best = (data.text || '').split(/\\n|\\r/).map(s=>s.trim()).filter(Boolean).sort((a,b)=>b.length-a.length)[0];
        if (best){ onDetected(best.slice(0,80), dataUrl); setStatus('Detected via OCR'); return; }
      }catch{}
    }
    setStatus('No text detected. Try different angle/light.');
  }
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        {!streaming ? <Button onClick={start}><Camera className="mr-2 w-4 h-4"/>Start Camera</Button> : <Button className="border-red-300 bg-red-50" onClick={stop}><CameraOff className="mr-2 w-4 h-4"/>Stop</Button>}
        <Button disabled={!streaming} onClick={snapAndDetect}><ScanText className="w-4 h-4 mr-2"/>Read Product</Button>
      </div>
      <div className="relative aspect-video rounded-xl overflow-hidden border bg-black/80">
        <video ref={videoRef} className="w-full h-full object-contain" />
      </div>
      <div className="text-xs text-slate-500">{status}</div>
      <canvas ref={canvasRef} className="hidden" />
    </div>
  )
}

export default function App(){
  const { items, add, remove, bulkAdd } = useInventory();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<'none'|'manual'|'receipt'|'product'|'recipes'>('none');

  const expiringSoon = useMemo(()=> items.filter(i => (daysUntil(i.expiry) ?? 999) <= 3).slice(0,6), [items]);
  const lowCount = useMemo(()=> items.filter(i => i.quantity <= 1).slice(0,6), [items]);
  const filtered = useMemo(()=> items.filter(i=> i.name.toLowerCase().includes(query.toLowerCase())), [items, query]);

  const onParsedReceipt = async (arr: Partial<InventoryItem>[]) => { setOpen('none'); await bulkAdd(arr, { area: 'Pantry' }); }
  const onDetectedProduct = async (name: string, imageDataUrl?: string) => { setOpen('none'); await bulkAdd([{ name, quantity: 1, imageDataUrl }], { area: 'Fridge' }); }

  const common = useMemo(()=>{
    const top = Object.entries(items.reduce((acc: Record<string, number>, it) => {
      const key = it.name.toLowerCase().split(/[,\\-]/)[0].trim();
      acc[key] = (acc[key]||0) + it.quantity;
      return acc;
    }, {})).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([k])=>k);
    return top;
  },[items]);
  const links = buildRecipeSearches(common);

  // Manual form state
  const [name, setName] = useState(''); const [quantity, setQuantity] = useState(1);
  const [unit, setUnit] = useState(''); const [area, setArea] = useState<Area>('Pantry'); const [expiry, setExpiry] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState<string|undefined>(undefined);

  return (
    <div className="max-w-7xl mx-auto p-4 md:p-8 space-y-6">
      <PrettyHeader/>
      <div className="grid lg:grid-cols-[1fr,360px] gap-6">
        <div className="space-y-6">
          <div className="grid md:grid-cols-4 gap-3">
            <Button onClick={()=>setOpen('receipt')}><ScanText className="w-4 h-4 mr-2"/>Scan Receipt</Button>
            <Button onClick={()=>setOpen('product')}><QrCode className="w-4 h-4 mr-2"/>Scan Product</Button>
            <Button onClick={()=>setOpen('manual')}><Plus className="w-4 h-4 mr-2"/>Add Manually</Button>
            <Button onClick={()=>setOpen('recipes')}><Link2 className="w-4 h-4 mr-2"/>Recipe Ideas</Button>
          </div>

          <div className="grid md:grid-cols-3 gap-4">
            <Card><div className="p-4 flex items-center gap-4"><div className="p-3 rounded-xl bg-slate-50"><svg width='20' height='20' viewBox='0 0 24 24'><path fill='currentColor' d='M3 6h18v2H3zm2 4h14v10H5z'/></svg></div><div><div className='text-sm text-slate-500'>Total Items</div><div className='text-2xl font-bold'>{items.length}</div></div></div></Card>
            <Card><div className="p-4 flex items-center gap-4"><div className="p-3 rounded-xl bg-slate-50"><CalendarClock className="w-5 h-5"/></div><div><div className='text-sm text-slate-500'>Expiring Soon</div><div className='text-2xl font-bold'>{expiringSoon.length}</div><div className='text-xs text-slate-500'>≤ 3 days</div></div></div></Card>
            <Card><div className="p-4 flex items-center gap-4"><div className="p-3 rounded-xl bg-slate-50"><Lightbulb className="w-5 h-5"/></div><div><div className='text-sm text-slate-500'>Low Stock</div><div className='text-2xl font-bold'>{lowCount.length}</div><div className='text-xs text-slate-500'>Qty ≤ 1</div></div></div></Card>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-60"/>
              <Input placeholder="Search your inventory..." className="pl-9" value={query} onChange={e=>setQuery(e.target.value)} />
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <Card>
              <div className="p-4">
                <h3 className="font-semibold mb-3 flex items-center gap-2"><CalendarClock className="w-4 h-4"/> Expiring Soon</h3>
                {expiringSoon.length ? (
                  <ul className="space-y-3">
                    {expiringSoon.map((it)=> (
                      <li key={it.id} className="flex items-center gap-3">
                        <span className="text-xs px-2 py-1 rounded-full border">{prettyDate(it.expiry)} ({daysUntil(it.expiry)}d)</span>
                        <div className="font-medium flex-1">{it.name}</div>
                        <span className="text-xs px-2 py-1 rounded-full border">Qty {it.quantity}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="text-slate-500 text-sm">Nothing expiring imminently.</div>
                )}
              </div>
            </Card>

            <Card>
              <div className="p-4 space-y-4">
                <h3 className="font-semibold mb-1">Quick Recipe Ideas</h3>
                <div className="text-sm text-slate-500">Based on your most common items</div>
                <div className="flex flex-wrap gap-2">
                  {common.map((c)=>(<span key={c} className="inline-flex items-center rounded-full border px-2 py-0.5 text-xs">{c}</span>))}
                </div>
                <div className="grid md:grid-cols-2 gap-3">
                  <a href={links.nyt} target="_blank" rel="noreferrer"><Button className="w-full">NYT Cooking search</Button></a>
                  <a href={links.ba} target="_blank" rel="noreferrer"><Button className="w-full">Bon Appétit search</Button></a>
                </div>
              </div>
            </Card>
          </div>

          <InventoryList items={filtered} onDelete={remove} />
        </div>

        <Card>
          <div className="p-4 space-y-3">
            <h3 className="font-semibold flex items-center gap-2"><Plus className="w-4 h-4"/> Add New</h3>
            <Button className="w-full" onClick={()=>setOpen('receipt')}><ScanText className="w-4 h-4 mr-2"/> Scan Receipt</Button>
            <Button className="w-full" onClick={()=>setOpen('product')}><QrCode className="w-4 h-4 mr-2"/> Scan Product</Button>
            <Button className="w-full" onClick={()=>setOpen('manual')}><Plus className="w-4 h-4 mr-2"/> Add Manually</Button>
            <Button className="w-full" onClick={()=>setOpen('recipes')}><Link2 className="w-4 h-4 mr-2"/> Recipe Ideas</Button>
          </div>
        </Card>
      </div>

      {/* Modals */}
      {open==='receipt' && (
        <div className="fixed inset-0 bg-black/40 grid place-items-center p-4">
          <Card className="max-w-5xl w-full"><div className="p-4 space-y-3">
            <div className="flex justify-between items-center"><h3 className="font-semibold">Scan Receipt</h3><Button onClick={()=>setOpen('none')}>Close</Button></div>
            <ReceiptScanner onParsed={arr=>{ setOpen('none'); bulkAdd(arr, { area: 'Pantry' }); }} />
          </div></Card></div>
      )}
      {open==='product' && (
        <div className="fixed inset-0 bg-black/40 grid place-items-center p-4">
          <Card className="max-w-4xl w-full"><div className="p-4 space-y-3">
            <div className="flex justify-between items-center"><h3 className="font-semibold">Scan Product</h3><Button onClick={()=>setOpen('none')}>Close</Button></div>
            <ProductScanner onDetected={(name,img)=>{ setOpen('none'); bulkAdd([{ name, quantity: 1, imageDataUrl: img }], { area: 'Fridge' }); }} />
          </div></Card></div>
      )}
      {open==='manual' && (
        <div className="fixed inset-0 bg-black/40 grid place-items-center p-4">
          <Card className="max-w-xl w-full"><div className="p-4 space-y-3">
            <div className="flex justify-between items-center"><h3 className="font-semibold">Add an Item</h3><Button onClick={()=>setOpen('none')}>Close</Button></div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div><div className="text-sm">Name</div><Input value={name} onChange={(e:any)=>setName(e.target.value)} placeholder="e.g., Greek yogurt"/></div>
              <div className="grid grid-cols-3 gap-2">
                <div><div className="text-sm">Qty</div><Input type="number" value={quantity} onChange={(e:any)=>setQuantity(parseInt(e.target.value||'1',10))}/></div>
                <div><div className="text-sm">Unit</div><Input value={unit} onChange={(e:any)=>setUnit(e.target.value)} placeholder="pcs, lb, oz"/></div>
                <div>
                  <div className="text-sm">Area</div>
                  <select value={area} onChange={(e)=>setArea(e.target.value as Area)} className="px-3 py-2 rounded-xl border w-full">
                    <option>Fridge</option><option>Freezer</option><option>Pantry</option><option>Kitchen</option>
                  </select>
                </div>
              </div>
              <div><div className="text-sm">Expiry</div><Input type="date" value={expiry} onChange={(e:any)=>setExpiry(e.target.value)} /></div>
              <div><div className="text-sm">Image</div><input type="file" accept="image/*" onChange={(e:any)=>{ const f=e.target.files?.[0]; if(!f) return; const r=new FileReader(); r.onload=()=>setImageDataUrl(r.result as string); r.readAsDataURL(f); }} /></div>
            </div>
            <Button className="w-full" onClick={()=>{ if(!name.trim()) return; add({ name, quantity, unit, area, expiry: expiry||undefined, imageDataUrl }); setName(''); setQuantity(1); setUnit(''); setArea('Pantry'); setExpiry(''); setImageDataUrl(undefined); setOpen('none'); }}>Add Item</Button>
            {imageDataUrl && <img src={imageDataUrl} className="w-full rounded-xl border" />}
          </div></Card></div>
      )}
      {open==='recipes' && (
        <div className="fixed inset-0 bg-black/40 grid place-items-center p-4">
          <Card className="max-w-xl w-full"><div className="p-4 space-y-3">
            <div className="flex justify-between items-center"><h3 className="font-semibold">Recipe Suggestions</h3><Button onClick={()=>setOpen('none')}>Close</Button></div>
            <div className="text-sm text-slate-500 mb-1">Based on your most common items</div>
            <div className="flex flex-wrap gap-2">{common.map(c=>(<span key={c} className="inline-flex items-center rounded-full border px-2 py-0.5 text-xs">{c}</span>))}</div>
            <div className="grid md:grid-cols-2 gap-3 mt-3">
              <a href={links.nyt} target="_blank" rel="noreferrer"><Button className="w-full">NYT Cooking search</Button></a>
              <a href={links.ba} target="_blank" rel="noreferrer"><Button className="w-full">Bon Appétit search</Button></a>
            </div>
          </div></Card></div>
      )}
      <footer className="pt-8 pb-4 text-center text-xs text-slate-500">Built as a PWA: installable & works offline (after first load). Camera/OCR on-device.</footer>
    </div>
  )
}
