import React, { useEffect, useState } from 'react';
import { BookOpen, Plus, CheckCircle, UploadCloud, Archive, FileJson, Eye, XCircle, Send, AlertTriangle } from 'lucide-react';

type Kind = 'recipes' | 'articles' | 'tutorials';
type Tab = Kind | 'imports' | 'jobs';
type Action = 'submit' | 'approve' | 'reject' | 'publish' | 'archive';

interface ContentItem {
  _id: string;
  title: string;
  status: string;
  language?: string;
  category_id?: string;
  category?: string;
  content_type?: string;
  latest_version_number?: number;
  version_number?: number;
  source_page_or_section?: string;
  exact_url?: string;
  extraction?: { confidence?: number; warnings?: string[] };
  updatedAt: string;
}

interface ImportResult {
  index: number;
  type: string;
  title?: string;
  external_id?: string;
  status: string;
  issues?: { path: string; message: string }[];
  note?: string;
  pages?: string;
  confidence?: number;
  warnings?: string[];
  created_id?: string;
  existing_id?: string;
}

interface ImportBatch {
  _id: string;
  kind?: 'json' | 'pdf';
  status: string;
  file_name?: string;
  source?: { title?: string };
  counts: Record<string, number>;
  package_errors?: { path: string; message: string }[];
  warnings?: string[];
  results?: ImportResult[];
  createdAt: string;
}

const API_BASE = `${import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1'}/admin/kb`;
const STATUSES = ['', 'DRAFT', 'PENDING_REVIEW', 'APPROVED', 'PUBLISHED', 'REJECTED', 'INDEX_FAILED', 'ARCHIVED'];
const KIND_SINGULAR: Record<Kind, 'recipe' | 'article' | 'tutorial'> = { recipes: 'recipe', articles: 'article', tutorials: 'tutorial' };

const STATUS_STYLE: Record<string, string> = {
  DRAFT: 'bg-gray-100 text-gray-700',
  PENDING_REVIEW: 'bg-blue-100 text-blue-700',
  APPROVED: 'bg-emerald-100 text-emerald-700',
  PUBLISHED: 'bg-amber-100 text-amber-800',
  REJECTED: 'bg-red-100 text-red-700',
  INDEX_FAILED: 'bg-red-100 text-red-700',
  ARCHIVED: 'bg-gray-200 text-gray-500',
  valid: 'bg-emerald-100 text-emerald-700',
  created: 'bg-emerald-100 text-emerald-700',
  invalid: 'bg-red-100 text-red-700',
  failed: 'bg-red-100 text-red-700',
  duplicate_in_package: 'bg-yellow-100 text-yellow-800',
  duplicate_existing: 'bg-yellow-100 text-yellow-800',
  skipped: 'bg-gray-100 text-gray-600',
};

function Badge({ value }: { value: string }) {
  return <span className={`px-2 py-0.5 rounded-full text-xs ${STATUS_STYLE[value] || 'bg-gray-100'}`}>{value}</span>;
}

function Confidence({ value }: { value?: number }) {
  if (value === undefined || value === null) return <span className="text-gray-400">-</span>;
  const pct = Math.round(value * 100);
  const color = pct >= 80 ? 'text-emerald-700' : pct >= 60 ? 'text-amber-700' : 'text-red-700';
  return <span className={`font-medium ${color}`}>{pct}%</span>;
}

function ImportReport({ batch }: { batch: ImportBatch }) {
  const c = batch.counts || {};
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 text-xs">
        <Badge value={batch.status} />
        {Object.entries(c)
          .filter(([k, v]) => k !== 'total' && v > 0)
          .map(([k, v]) => (
            <span key={k} className="px-2 py-0.5 rounded bg-gray-50 border">
              {k.replace(/_/g, ' ')}: <b>{v}</b>
            </span>
          ))}
        <span className="px-2 py-0.5 rounded bg-gray-50 border">total: <b>{c.total || 0}</b></span>
      </div>
      {(batch.package_errors || []).length > 0 && (
        <div className="p-3 bg-red-50 text-red-700 rounded text-sm space-y-1">
          {batch.package_errors!.map((e, i) => (
            <div key={i}><b>{e.path || 'package'}</b>: {e.message}</div>
          ))}
        </div>
      )}
      {(batch.warnings || []).map((w, i) => (
        <div key={i} className="p-2 bg-amber-50 text-amber-800 rounded text-sm flex gap-2"><AlertTriangle className="w-4 h-4 shrink-0" />{w}</div>
      ))}
      {(batch.results || []).length > 0 && (
        <div className="max-h-96 overflow-auto border rounded">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 sticky top-0">
              <tr>
                <th className="p-2">#</th>
                <th className="p-2">Type</th>
                <th className="p-2">Title</th>
                {batch.kind === 'pdf' && <th className="p-2">Pages</th>}
                {batch.kind === 'pdf' && <th className="p-2">Confidence</th>}
                <th className="p-2">Status</th>
                <th className="p-2">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {batch.results!.map((r, i) => (
                <tr key={i} className="align-top">
                  <td className="p-2">{r.index}</td>
                  <td className="p-2">{r.type}</td>
                  <td className="p-2 font-medium">{r.title || r.external_id || '-'}</td>
                  {batch.kind === 'pdf' && <td className="p-2 whitespace-nowrap">{r.pages}</td>}
                  {batch.kind === 'pdf' && <td className="p-2"><Confidence value={r.confidence} /></td>}
                  <td className="p-2"><Badge value={r.status} /></td>
                  <td className="p-2 space-y-0.5">
                    {r.note && <div className="text-gray-600">{r.note}</div>}
                    {(r.issues || []).map((e, j) => (
                      <div key={j} className="text-red-600">{e.path}: {e.message}</div>
                    ))}
                    {(r.warnings || []).map((w, j) => (
                      <div key={j} className="text-amber-700">⚠ {w}</div>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function KnowledgeBasePage() {
  const [tab, setTab] = useState<Tab>('recipes');
  const [items, setItems] = useState<ContentItem[]>([]);
  const [total, setTotal] = useState(0);
  const [jobs, setJobs] = useState<any[]>([]);
  const [imports, setImports] = useState<ImportBatch[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Detail / review panel
  const [detail, setDetail] = useState<{ kind: Kind; data: any } | null>(null);

  // PDF upload
  const [showPdfModal, setShowPdfModal] = useState(false);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfTitle, setPdfTitle] = useState('');
  const [pdfLanguage, setPdfLanguage] = useState('en');
  const [pdfMode, setPdfMode] = useState<'review' | 'document'>('review');
  const [pdfReport, setPdfReport] = useState<ImportBatch | null>(null);

  // JSON import
  const [showImport, setShowImport] = useState(false);
  const [jsonFile, setJsonFile] = useState<File | null>(null);
  const [importBatch, setImportBatch] = useState<ImportBatch | null>(null);
  const [viewBatch, setViewBatch] = useState<ImportBatch | null>(null);

  // Manual recipe draft
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('cakes');
  const [language, setLanguage] = useState('en');
  const [yieldVal, setYieldVal] = useState(8);
  const [yieldUnit, setYieldUnit] = useState('servings');
  const [ingredientName, setIngredientName] = useState('Flour');
  const [ingredientQty, setIngredientQty] = useState(200);
  const [ingredientUnit, setIngredientUnit] = useState('g');
  const [stepText, setStepText] = useState('Mix ingredients and bake at 180C for 30 minutes.');

  const token = localStorage.getItem('bakery_admin_token') || '';
  const authHeader: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  const headers = { 'Content-Type': 'application/json', ...authHeader };

  const api = async (path: string, init: RequestInit = {}) => {
    const res = await fetch(`${API_BASE}${path}`, { ...init, headers: { ...(init.body instanceof FormData ? authHeader : headers), ...(init.headers || {}) } });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(body.message || `Request failed (${res.status})`), { body });
    return body;
  };

  const loadData = async () => {
    setError(null);
    try {
      if (tab === 'jobs') {
        setJobs((await api('/jobs')).data || []);
      } else if (tab === 'imports') {
        setImports((await api('/imports?limit=50')).data?.items || []);
      } else {
        const qs = new URLSearchParams({ limit: '100', ...(statusFilter ? { status: statusFilter } : {}) });
        const data = (await api(`/${tab}?${qs}`)).data;
        setItems(data?.items || []);
        setTotal(data?.total || 0);
      }
    } catch (e: any) {
      setError(e.message);
    }
  };

  useEffect(() => {
    setSelected([]);
    loadData();
  }, [tab, statusFilter]);

  const run = async (fn: () => Promise<void>) => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await fn();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const runAction = (kind: Kind, id: string, action: Action) =>
    run(async () => {
      let body: string | undefined;
      if (action === 'reject') {
        const reason = window.prompt('Reason for rejection (min 3 characters)');
        if (!reason) return;
        body = JSON.stringify({ reason });
      }
      if (action === 'archive' && !window.confirm('Archive this item? It is removed from chatbot answers immediately.')) return;
      await api(`/${kind}/${id}/${action}`, { method: 'POST', body });
      setNotice(`${KIND_SINGULAR[kind]} ${action} done`);
      if (detail) await openDetail(kind, id);
      await loadData();
    });

  const bulk = (action: 'submit' | 'approve' | 'reject') =>
    run(async () => {
      if (tab === 'imports' || tab === 'jobs' || !selected.length) return;
      let reason: string | undefined;
      if (action === 'reject') {
        reason = window.prompt('Reason for rejecting all selected items') || undefined;
        if (!reason) return;
      }
      const kind = KIND_SINGULAR[tab];
      const res = await api('/review/bulk', { method: 'POST', body: JSON.stringify({ action, reason, items: selected.map((id) => ({ kind, id })) }) });
      const failed = (res.data?.results || []).filter((r: any) => !r.ok);
      setNotice(`${action}: ${selected.length - failed.length} done${failed.length ? `, ${failed.length} failed (${failed[0].error})` : ''}`);
      setSelected([]);
      await loadData();
    });

  const openDetail = async (kind: Kind, id: string) => {
    const data = (await api(`/${kind}/${id}`)).data;
    setDetail({ kind, data });
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      await api('/recipes', {
        method: 'POST',
        body: JSON.stringify({
          title,
          category_id: category,
          language,
          yield: { value: Number(yieldVal), unit: yieldUnit },
          ingredients: [{ position: 1, name: ingredientName, quantity: Number(ingredientQty), unit: ingredientUnit }],
          steps: [{ position: 1, instruction: stepText }],
        }),
      });
      setShowCreate(false);
      setTitle('');
      await loadData();
    });
  };

  const handleUploadPdf = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pdfFile) return;
    run(async () => {
      const form = new FormData();
      form.append('file', pdfFile);
      if (pdfTitle) form.append('title', pdfTitle);
      form.append('language', pdfLanguage);
      form.append('mode', pdfMode);
      const res = await api('/upload-pdf', { method: 'POST', body: form });
      setNotice(res.message);
      if (res.data?.import) setPdfReport(res.data.import);
      else setShowPdfModal(false);
      setPdfFile(null);
      await loadData();
    });
  };

  const handleDryRun = (e: React.FormEvent) => {
    e.preventDefault();
    if (!jsonFile) return;
    run(async () => {
      const form = new FormData();
      form.append('file', jsonFile);
      try {
        const res = await api('/imports?dry_run=true', { method: 'POST', body: form });
        setImportBatch(res.data);
      } catch (err: any) {
        if (err.body?.data) setImportBatch(err.body.data); // 422: show the rejection report
        else throw err;
      }
    });
  };

  const commitImport = (onDuplicate: 'skip' | 'new_version') =>
    run(async () => {
      if (!importBatch) return;
      const res = await api(`/imports/${importBatch._id}/commit?on_duplicate=${onDuplicate}`, { method: 'POST' });
      setImportBatch(res.data);
      setNotice('Import committed. All records are DRAFTs waiting for review.');
      await loadData();
    });

  const closeImport = () => {
    setShowImport(false);
    setImportBatch(null);
    setJsonFile(null);
  };

  const isContentTab = tab === 'recipes' || tab === 'articles' || tab === 'tutorials';
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const detailVersion = detail?.kind === 'recipes' ? detail.data.versions?.[0] : null;
  const detailExtraction = detail ? (detail.kind === 'recipes' ? detailVersion?.extraction : detail.data.extraction) : null;

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <BookOpen className="w-6 h-6 text-amber-600" />
          <h1 className="text-2xl font-bold text-gray-900">Chatbot Knowledge Base</h1>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setShowImport(true)} className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">
            <FileJson className="w-4 h-4" /> Import JSON
          </button>
          <button onClick={() => { setPdfReport(null); setShowPdfModal(true); }} className="flex items-center gap-2 px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800">
            <UploadCloud className="w-4 h-4" /> Upload PDF
          </button>
          <button onClick={() => setShowCreate(true)} className="flex items-center gap-2 px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700">
            <Plus className="w-4 h-4" /> New Recipe Draft
          </button>
        </div>
      </div>

      <p className="text-sm text-gray-600">
        Uploads and imports create <b>drafts</b>. The chatbot only uses items after they are approved and published.
      </p>

      {error && <div className="p-3 bg-red-50 text-red-700 rounded-lg text-sm">{error}</div>}
      {notice && <div className="p-3 bg-emerald-50 text-emerald-700 rounded-lg text-sm">{notice}</div>}

      <div className="flex gap-2 border-b border-gray-200 pb-2">
        {(['recipes', 'articles', 'tutorials', 'imports', 'jobs'] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => { setTab(t); setStatusFilter(''); }}
            className={`px-3 py-1.5 rounded-md text-sm font-medium capitalize ${tab === t ? 'bg-amber-100 text-amber-800' : 'text-gray-600'}`}
          >
            {t === 'jobs' ? 'Ingestion jobs' : t}
            {tab === t && isContentTab ? ` (${total})` : ''}
          </button>
        ))}
      </div>

      {isContentTab && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {STATUSES.map((s) => (
              <button
                key={s || 'ALL'}
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1 rounded-full text-xs font-medium border ${statusFilter === s ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-700 border-gray-300'}`}
              >
                {s || 'ALL'}
              </button>
            ))}
            {selected.length > 0 && (
              <div className="ml-auto flex items-center gap-2 text-xs">
                <span>{selected.length} selected</span>
                <button disabled={busy} onClick={() => bulk('submit')} className="px-2 py-1 border rounded">Submit</button>
                <button disabled={busy} onClick={() => bulk('approve')} className="px-2 py-1 border rounded text-emerald-700">Approve</button>
                <button disabled={busy} onClick={() => bulk('reject')} className="px-2 py-1 border rounded text-red-700">Reject</button>
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="p-3 w-8">
                    <input type="checkbox" checked={items.length > 0 && selected.length === items.length} onChange={(e) => setSelected(e.target.checked ? items.map((i) => i._id) : [])} />
                  </th>
                  <th className="p-3">Title</th>
                  <th className="p-3">{tab === 'recipes' ? 'Category' : tab === 'articles' ? 'Type / pages' : 'URL'}</th>
                  <th className="p-3">Lang</th>
                  {tab === 'articles' && <th className="p-3">Confidence</th>}
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {items.length === 0 && (
                  <tr><td colSpan={7} className="p-6 text-center text-gray-500">Nothing here.</td></tr>
                )}
                {items.map((r) => (
                  <tr key={r._id}>
                    <td className="p-3"><input type="checkbox" checked={selected.includes(r._id)} onChange={() => toggle(r._id)} /></td>
                    <td className="p-3 font-medium">
                      {r.title}
                      {tab === 'recipes' && <span className="ml-1 text-xs text-gray-400">v{r.latest_version_number}</span>}
                    </td>
                    <td className="p-3 text-gray-600">
                      {tab === 'recipes' && r.category_id}
                      {tab === 'articles' && `${r.content_type || ''} ${r.source_page_or_section ? `· ${r.source_page_or_section}` : ''}`}
                      {tab === 'tutorials' && <span className="truncate inline-block max-w-xs align-bottom">{r.exact_url}</span>}
                    </td>
                    <td className="p-3 uppercase">{r.language}</td>
                    {tab === 'articles' && (
                      <td className="p-3">
                        <Confidence value={r.extraction?.confidence} />
                        {(r.extraction?.warnings?.length || 0) > 0 && <AlertTriangle className="inline w-3 h-3 ml-1 text-amber-600" />}
                      </td>
                    )}
                    <td className="p-3"><Badge value={r.status} /></td>
                    <td className="p-3 text-right space-x-2 whitespace-nowrap">
                      <button onClick={() => run(() => openDetail(tab as Kind, r._id))} className="text-xs text-gray-700 hover:underline inline-flex items-center gap-1"><Eye className="w-3 h-3" />Review</button>
                      {['DRAFT', 'REJECTED'].includes(r.status) && (
                        <button onClick={() => runAction(tab as Kind, r._id, 'submit')} className="text-xs text-blue-600 hover:underline inline-flex items-center gap-1"><Send className="w-3 h-3" />Submit</button>
                      )}
                      {['DRAFT', 'PENDING_REVIEW'].includes(r.status) && (
                        <button onClick={() => runAction(tab as Kind, r._id, 'approve')} className="text-xs text-emerald-600 hover:underline inline-flex items-center gap-1"><CheckCircle className="w-3 h-3" />Approve</button>
                      )}
                      {['DRAFT', 'PENDING_REVIEW', 'APPROVED'].includes(r.status) && (
                        <button onClick={() => runAction(tab as Kind, r._id, 'reject')} className="text-xs text-red-600 hover:underline inline-flex items-center gap-1"><XCircle className="w-3 h-3" />Reject</button>
                      )}
                      {['APPROVED', 'INDEX_FAILED'].includes(r.status) && (
                        <button onClick={() => runAction(tab as Kind, r._id, 'publish')} className="text-xs text-amber-600 hover:underline inline-flex items-center gap-1"><UploadCloud className="w-3 h-3" />Publish</button>
                      )}
                      {r.status !== 'ARCHIVED' && (
                        <button onClick={() => runAction(tab as Kind, r._id, 'archive')} className="text-xs text-red-600 hover:underline inline-flex items-center gap-1"><Archive className="w-3 h-3" />Archive</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'imports' && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="p-3">When</th>
                <th className="p-3">Kind</th>
                <th className="p-3">Source</th>
                <th className="p-3">Status</th>
                <th className="p-3">Created / total</th>
                <th className="p-3 text-right">Report</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {imports.map((b) => (
                <tr key={b._id}>
                  <td className="p-3">{new Date(b.createdAt).toLocaleString()}</td>
                  <td className="p-3 uppercase">{b.kind || 'json'}</td>
                  <td className="p-3">{b.source?.title || b.file_name || '-'}</td>
                  <td className="p-3"><Badge value={b.status} /></td>
                  <td className="p-3">{b.counts?.created || 0} / {b.counts?.total || 0}</td>
                  <td className="p-3 text-right">
                    <button onClick={() => run(async () => setViewBatch((await api(`/imports/${b._id}`)).data))} className="text-xs text-gray-700 hover:underline">View</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'jobs' && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="p-3">Operation</th>
                <th className="p-3">Entity</th>
                <th className="p-3">Status</th>
                <th className="p-3">Attempts</th>
                <th className="p-3">Error</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {jobs.map((j) => (
                <tr key={j._id}>
                  <td className="p-3 font-medium">{j.operation}</td>
                  <td className="p-3">{j.entity_type} ({String(j.entity_id).slice(-6)})</td>
                  <td className="p-3">{j.status}</td>
                  <td className="p-3">{j.attempts}</td>
                  <td className="p-3 text-red-600 text-xs">{j.error_message || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Review panel */}
      {detail && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl p-6 max-w-3xl w-full max-h-[90vh] overflow-auto space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold">{detail.kind === 'recipes' ? detail.data.recipe.title : detail.data.title}</h2>
                <div className="text-xs text-gray-500 mt-1 space-x-2">
                  <Badge value={detail.kind === 'recipes' ? detail.data.recipe.status : detail.data.status} />
                  {detailVersion && <span>version {detailVersion.version_number} ({detailVersion.status})</span>}
                  {detailVersion?.provenance && <span>· {detailVersion.provenance}</span>}
                  {detail.kind === 'articles' && detail.data.source_page_or_section && <span>· {detail.data.source_page_or_section}</span>}
                </div>
              </div>
              <button onClick={() => setDetail(null)} className="text-gray-500 hover:text-gray-800">✕</button>
            </div>

            {detailExtraction && (
              <div className="p-3 bg-amber-50 rounded text-sm space-y-1">
                <div>Extracted automatically. Confidence: <Confidence value={detailExtraction.confidence} />. Check it against the source before approving.</div>
                {(detailExtraction.warnings || []).map((w: string, i: number) => (
                  <div key={i} className="text-amber-800">⚠ {w}</div>
                ))}
              </div>
            )}

            {detailVersion && (
              <div className="grid md:grid-cols-2 gap-4 text-sm">
                <div>
                  <h3 className="font-semibold mb-1">Ingredients</h3>
                  <ul className="space-y-1">
                    {detailVersion.ingredients.map((ing: any) => (
                      <li key={ing.position} className={ing.quantity == null ? 'text-amber-800' : ''}>
                        {ing.quantity != null ? `${ing.quantity} ${ing.unit} ${ing.name}` : ing.raw_text || ing.name}
                        {ing.preparation_note && <span className="text-gray-500"> ({ing.preparation_note})</span>}
                        {ing.raw_text && ing.quantity != null && <div className="text-xs text-gray-400">source: {ing.raw_text}</div>}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-3 text-gray-600 space-y-0.5">
                    <div>Yield: {detailVersion.yield?.value} {detailVersion.yield?.unit}</div>
                    {detailVersion.oven?.temperature && <div>Oven: {detailVersion.oven.temperature}°{detailVersion.oven.unit}</div>}
                    {detailVersion.timing && (
                      <div>
                        Time: {['prep_minutes', 'cook_minutes', 'total_minutes'].filter((k) => detailVersion.timing[k] != null).map((k) => `${k.split('_')[0]} ${detailVersion.timing[k]} min`).join(', ') || '-'}
                      </div>
                    )}
                  </div>
                </div>
                <div>
                  <h3 className="font-semibold mb-1">Steps</h3>
                  <ol className="list-decimal ml-5 space-y-1">
                    {detailVersion.steps.map((s: any) => <li key={s.position}>{s.instruction}</li>)}
                  </ol>
                </div>
              </div>
            )}

            {detail.kind === 'articles' && (
              <pre className="whitespace-pre-wrap text-sm bg-gray-50 p-3 rounded max-h-96 overflow-auto">{detail.data.content}</pre>
            )}
            {detail.kind === 'tutorials' && (
              <div className="text-sm space-y-1">
                <div><a className="text-blue-600 underline" href={detail.data.exact_url} target="_blank" rel="noreferrer">{detail.data.exact_url}</a></div>
                {detail.data.description && <p>{detail.data.description}</p>}
                <div className="text-gray-500">Access: {detail.data.access_level}</div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t">
              {(() => {
                const id = detail.kind === 'recipes' ? detail.data.recipe._id : detail.data._id;
                const status = detail.kind === 'recipes' ? detailVersion?.status : detail.data.status;
                return (
                  <>
                    {['DRAFT', 'REJECTED'].includes(status) && <button disabled={busy} onClick={() => runAction(detail.kind, id, 'submit')} className="px-3 py-1.5 border rounded text-sm">Submit for review</button>}
                    {['DRAFT', 'PENDING_REVIEW', 'APPROVED'].includes(status) && <button disabled={busy} onClick={() => runAction(detail.kind, id, 'reject')} className="px-3 py-1.5 border rounded text-sm text-red-700">Reject</button>}
                    {['DRAFT', 'PENDING_REVIEW'].includes(status) && <button disabled={busy} onClick={() => runAction(detail.kind, id, 'approve')} className="px-3 py-1.5 bg-emerald-600 text-white rounded text-sm">Approve</button>}
                    {['APPROVED', 'INDEX_FAILED'].includes(status) && <button disabled={busy} onClick={() => runAction(detail.kind, id, 'publish')} className="px-3 py-1.5 bg-amber-600 text-white rounded text-sm">Publish to chatbot</button>}
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Import report viewer */}
      {viewBatch && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl p-6 max-w-4xl w-full max-h-[90vh] overflow-auto space-y-4">
            <div className="flex justify-between">
              <h2 className="text-lg font-bold">Import report: {viewBatch.source?.title || viewBatch.file_name}</h2>
              <button onClick={() => setViewBatch(null)} className="text-gray-500 hover:text-gray-800">✕</button>
            </div>
            <ImportReport batch={viewBatch} />
          </div>
        </div>
      )}

      {/* JSON import */}
      {showImport && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl p-6 max-w-4xl w-full max-h-[90vh] overflow-auto space-y-4">
            <div className="flex justify-between">
              <h2 className="text-lg font-bold">Import knowledge package (JSON)</h2>
              <button onClick={closeImport} className="text-gray-500 hover:text-gray-800">✕</button>
            </div>
            <p className="text-sm text-gray-600">
              Accepts recipes, articles and tutorials only (package_version "1.0"). The first step is a dry run: nothing is created until you commit,
              and committed records are drafts. Products, courses, orders and users are refused.
            </p>
            {!importBatch && (
              <form onSubmit={handleDryRun} className="flex gap-2">
                <input type="file" accept="application/json,.json" onChange={(e) => setJsonFile(e.target.files?.[0] || null)} className="flex-1 border rounded p-2 text-sm" required />
                <button type="submit" disabled={busy} className="px-4 py-2 bg-gray-900 text-white rounded">{busy ? 'Checking...' : 'Validate (dry run)'}</button>
              </form>
            )}
            {importBatch && <ImportReport batch={importBatch} />}
            {importBatch?.status === 'VALIDATED' && (
              <div className="flex justify-end gap-2">
                <button onClick={() => setImportBatch(null)} className="px-4 py-2 border rounded">Choose another file</button>
                <button disabled={busy} onClick={() => commitImport('new_version')} className="px-4 py-2 border rounded" title="Existing recipes get a new draft version; their published version stays live">
                  Commit (new draft versions for existing recipes)
                </button>
                <button disabled={busy || !(importBatch.counts.valid > 0)} onClick={() => commitImport('skip')} className="px-4 py-2 bg-amber-600 text-white rounded">
                  Commit {importBatch.counts.valid || 0} valid as drafts
                </button>
              </div>
            )}
            {importBatch && importBatch.status !== 'VALIDATED' && (
              <div className="flex justify-end gap-2">
                <button onClick={() => setImportBatch(null)} className="px-4 py-2 border rounded">Import another</button>
                <button onClick={closeImport} className="px-4 py-2 bg-gray-900 text-white rounded">Close</button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PDF upload */}
      {showPdfModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <div className={`bg-white rounded-xl p-6 w-full space-y-4 max-h-[90vh] overflow-auto ${pdfReport ? 'max-w-4xl' : 'max-w-md'}`}>
            <h2 className="text-lg font-bold">Upload Baking PDF</h2>
            {!pdfReport && (
              <form onSubmit={handleUploadPdf} className="space-y-4">
                <input type="file" accept="application/pdf,.pdf" onChange={(e) => setPdfFile(e.target.files?.[0] || null)} className="w-full border rounded p-2 text-sm" required />
                <input className="w-full border rounded p-2" placeholder="Document Title (optional)" value={pdfTitle} onChange={(e) => setPdfTitle(e.target.value)} />
                <select className="w-full border rounded p-2" value={pdfLanguage} onChange={(e) => setPdfLanguage(e.target.value)}>
                  <option value="en">English</option>
                  <option value="ur">Urdu</option>
                  <option value="roman_ur">Roman Urdu</option>
                </select>
                <select className="w-full border rounded p-2" value={pdfMode} onChange={(e) => setPdfMode(e.target.value as 'review' | 'document')}>
                  <option value="review">Split into recipe and section drafts (recommended)</option>
                  <option value="document">Keep as one document draft</option>
                </select>
                <p className="text-xs text-gray-500">Extracted content is never published automatically. Review each draft, then approve and publish it.</p>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setShowPdfModal(false)} className="px-4 py-2 border rounded">Cancel</button>
                  <button type="submit" disabled={busy} className="px-4 py-2 bg-gray-900 text-white rounded">{busy ? 'Extracting...' : 'Upload & extract'}</button>
                </div>
              </form>
            )}
            {pdfReport && (
              <>
                <ImportReport batch={pdfReport} />
                <div className="flex justify-end gap-2">
                  <button onClick={() => { setShowPdfModal(false); setPdfReport(null); setTab('recipes'); setStatusFilter('DRAFT'); }} className="px-4 py-2 bg-amber-600 text-white rounded">
                    Go to review queue
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <form onSubmit={handleCreate} className="bg-white rounded-xl p-6 max-w-lg w-full space-y-4">
            <h2 className="text-lg font-bold">New Recipe Draft</h2>
            <input className="w-full border rounded p-2" placeholder="Recipe Title" value={title} onChange={(e) => setTitle(e.target.value)} required />
            <div className="grid grid-cols-2 gap-2">
              <input className="border rounded p-2" placeholder="Category" value={category} onChange={(e) => setCategory(e.target.value)} required />
              <select className="border rounded p-2" value={language} onChange={(e) => setLanguage(e.target.value)}>
                <option value="en">English</option>
                <option value="ur">Urdu</option>
                <option value="roman_ur">Roman Urdu</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input type="number" className="border rounded p-2" value={yieldVal} onChange={(e) => setYieldVal(Number(e.target.value))} required />
              <input className="border rounded p-2" value={yieldUnit} onChange={(e) => setYieldUnit(e.target.value)} required />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input className="border rounded p-2" value={ingredientName} onChange={(e) => setIngredientName(e.target.value)} required />
              <input type="number" className="border rounded p-2" value={ingredientQty} onChange={(e) => setIngredientQty(Number(e.target.value))} required />
              <input className="border rounded p-2" value={ingredientUnit} onChange={(e) => setIngredientUnit(e.target.value)} required />
            </div>
            <textarea className="w-full border rounded p-2" rows={3} value={stepText} onChange={(e) => setStepText(e.target.value)} required />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 border rounded">Cancel</button>
              <button type="submit" className="px-4 py-2 bg-amber-600 text-white rounded">Save Draft</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
