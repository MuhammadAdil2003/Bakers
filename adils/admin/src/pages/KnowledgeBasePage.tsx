import React, { useEffect, useState } from 'react';
import { BookOpen, Plus, CheckCircle, UploadCloud, Archive, RefreshCw, History } from 'lucide-react';

interface RecipeItem {
  _id: string;
  title: string;
  category_id: string;
  language: string;
  status: string;
  latest_version_number: number;
  updatedAt: string;
}

const API_BASE = `${import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1'}/admin/kb`;

export function KnowledgeBasePage() {
  const [recipes, setRecipes] = useState<RecipeItem[]>([]);
  const [jobs, setJobs] = useState<any[]>([]);
  const [tab, setTab] = useState<'recipes' | 'jobs'>('recipes');
  const [statusFilter, setStatusFilter] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [showPdfModal, setShowPdfModal] = useState(false);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfTitle, setPdfTitle] = useState('');
  const [pdfLanguage, setPdfLanguage] = useState('en');
  const [pdfUploading, setPdfUploading] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('cakes');
  const [language, setLanguage] = useState('en');
  const [yieldVal, setYieldVal] = useState(8);
  const [yieldUnit, setYieldUnit] = useState('servings');
  const [ingredientName, setIngredientName] = useState('Flour');
  const [ingredientQty, setIngredientQty] = useState(200);
  const [ingredientUnit, setIngredientUnit] = useState('g');
  const [stepText, setStepText] = useState('Mix ingredients and bake at 180C for 30 minutes.');
  const [error, setError] = useState<string | null>(null);

  const token = localStorage.getItem('bakery_admin_token') || '';
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const loadData = async () => {
    try {
      const qs = statusFilter ? `?status=${statusFilter}` : '';
      const [rRes, jRes] = await Promise.all([
        fetch(`${API_BASE}/recipes${qs}`, { headers }),
        fetch(`${API_BASE}/jobs`, { headers }),
      ]);
      if (rRes.ok) {
        const rData = await rRes.json();
        setRecipes(rData.data?.items || []);
      }
      if (jRes.ok) {
        const jData = await jRes.json();
        setJobs(jData.data || []);
      }
    } catch (e: any) {
      setError(e.message);
    }
  };

  useEffect(() => {
    loadData();
  }, [statusFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch(`${API_BASE}/recipes`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        title,
        category_id: category,
        language,
        yield: { value: Number(yieldVal), unit: yieldUnit },
        ingredients: [{ position: 1, name: ingredientName, quantity: Number(ingredientQty), unit: ingredientUnit }],
        steps: [{ position: 1, instruction: stepText }],
      }),
    });
    if (!res.ok) {
      const err = await res.json();
      setError(err.message || 'Failed to create draft');
      return;
    }
    setShowCreate(false);
    setTitle('');
    loadData();
  };

  const handleUploadPdf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pdfFile) return;
    setError(null);
    setPdfUploading(true);
    try {
      const form = new FormData();
      form.append('file', pdfFile);
      if (pdfTitle) form.append('title', pdfTitle);
      form.append('language', pdfLanguage);

      const res = await fetch(`${API_BASE}/upload-pdf`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: form,
      });
      if (!res.ok) {
        const err = await res.json();
        setError(err.message || 'Failed to upload PDF');
        return;
      }
      setShowPdfModal(false);
      setPdfFile(null);
      setPdfTitle('');
      loadData();
    } finally {
      setPdfUploading(false);
    }
  };

  const runAction = async (id: string, action: 'submit' | 'approve' | 'publish' | 'archive') => {
    setError(null);
    const res = await fetch(`${API_BASE}/recipes/${id}/${action}`, { method: 'POST', headers });
    if (!res.ok) {
      const err = await res.json();
      setError(err.message || `Action ${action} failed`);
      return;
    }
    loadData();
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <BookOpen className="w-6 h-6 text-amber-600" />
          <h1 className="text-2xl font-bold text-gray-900">Chatbot Knowledge Base</h1>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowPdfModal(true)}
            className="flex items-center gap-2 px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800"
          >
            <UploadCloud className="w-4 h-4" /> Upload PDF
          </button>
          <button
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-2 px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700"
          >
            <Plus className="w-4 h-4" /> New Recipe Draft
          </button>
        </div>
      </div>

      {error && <div className="p-3 bg-red-50 text-red-700 rounded-lg text-sm">{error}</div>}

      <div className="flex gap-4 border-b border-gray-200 pb-2">
        <button
          onClick={() => setTab('recipes')}
          className={`px-3 py-1.5 rounded-md text-sm font-medium ${tab === 'recipes' ? 'bg-amber-100 text-amber-800' : 'text-gray-600'}`}
        >
          Recipes ({recipes.length})
        </button>
        <button
          onClick={() => setTab('jobs')}
          className={`px-3 py-1.5 rounded-md text-sm font-medium ${tab === 'jobs' ? 'bg-amber-100 text-amber-800' : 'text-gray-600'}`}
        >
          Ingestion Jobs ({jobs.length})
        </button>
      </div>

      {tab === 'recipes' && (
        <div className="space-y-4">
          <div className="flex gap-2">
            {['', 'DRAFT', 'PENDING_REVIEW', 'APPROVED', 'PUBLISHED', 'INDEX_FAILED', 'ARCHIVED'].map((s) => (
              <button
                key={s || 'ALL'}
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1 rounded-full text-xs font-medium border ${
                  statusFilter === s ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-700 border-gray-300'
                }`}
              >
                {s || 'ALL'}
              </button>
            ))}
          </div>

          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="p-3">Title</th>
                  <th className="p-3">Category</th>
                  <th className="p-3">Lang</th>
                  <th className="p-3">Version</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {recipes.map((r) => (
                  <tr key={r._id}>
                    <td className="p-3 font-medium">{r.title}</td>
                    <td className="p-3">{r.category_id}</td>
                    <td className="p-3 uppercase">{r.language}</td>
                    <td className="p-3">v{r.latest_version_number}</td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 rounded-full text-xs bg-gray-100">{r.status}</span>
                    </td>
                    <td className="p-3 text-right space-x-2">
                      <button onClick={() => runAction(r._id, 'submit')} className="text-xs text-blue-600 hover:underline">Submit</button>
                      <button onClick={() => runAction(r._id, 'approve')} className="text-xs text-emerald-600 hover:underline inline-flex items-center gap-1"><CheckCircle className="w-3 h-3" />Approve</button>
                      <button onClick={() => runAction(r._id, 'publish')} className="text-xs text-amber-600 hover:underline inline-flex items-center gap-1"><UploadCloud className="w-3 h-3" />Publish</button>
                      <button onClick={() => runAction(r._id, 'archive')} className="text-xs text-red-600 hover:underline inline-flex items-center gap-1"><Archive className="w-3 h-3" />Archive</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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

      {showPdfModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <form onSubmit={handleUploadPdf} className="bg-white rounded-xl p-6 max-w-md w-full space-y-4">
            <h2 className="text-lg font-bold">Upload Baking PDF</h2>
            <input
              type="file"
              accept="application/pdf,.pdf"
              onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
              className="w-full border rounded p-2 text-sm"
              required
            />
            <input
              className="w-full border rounded p-2"
              placeholder="Document Title (optional)"
              value={pdfTitle}
              onChange={(e) => setPdfTitle(e.target.value)}
            />
            <select
              className="w-full border rounded p-2"
              value={pdfLanguage}
              onChange={(e) => setPdfLanguage(e.target.value)}
            >
              <option value="en">English</option>
              <option value="ur">Urdu</option>
              <option value="roman_ur">Roman Urdu</option>
            </select>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowPdfModal(false)} className="px-4 py-2 border rounded">Cancel</button>
              <button type="submit" disabled={pdfUploading} className="px-4 py-2 bg-gray-900 text-white rounded">
                {pdfUploading ? 'Indexing...' : 'Upload & Index'}
              </button>
            </div>
          </form>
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
