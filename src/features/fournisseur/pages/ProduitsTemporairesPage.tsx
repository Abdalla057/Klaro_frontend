import { useState } from "react";
import { Check, PackagePlus, RefreshCw, X } from "lucide-react";
import { useAllPages } from "../../../hooks/useAllPages";
import { getApiError } from "../../../services/apiError";
import { getAllProduitsTemporaires, ignorerProduitTemporaire, integrerProduitTemporaire } from "../../../services/commerceService";
import type { ProduitTemporaire } from "../../../types/commerce";
import { Alert } from "../../../shared/ui/alert";
import { Badge } from "../../../shared/ui/badge";
import { Button } from "../../../shared/ui/button/button";
import { EmptyState } from "../../../shared/ui/empty-state";
import { ErrorState } from "../../../shared/ui/error-state";
import { Input } from "../../../shared/ui/input";
import { TableSkeleton } from "../../../shared/ui/loading";
import { Modal } from "../../../shared/ui/modal";
import { PageHeader } from "../../../shared/ui/page-header";
import { formatDate } from "../lib/format";

export function ProduitsTemporairesPage() {
  const produits = useAllPages(getAllProduitsTemporaires);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [target, setTarget] = useState<ProduitTemporaire | null>(null);
  const [form, setForm] = useState({ nom: "", reference: "", prix_vente: "", seuil_alerte_stock: "5", stock_initial: "0" });

  const items = (produits.data?.items ?? []).filter((p) => p.statut === "EN_ATTENTE");

  const openIntegrer = (p: ProduitTemporaire) => { setTarget(p); setForm({ nom: p.nom, reference: "", prix_vente: p.prix_utilise || "", seuil_alerte_stock: "5", stock_initial: "0" }); };

  const handleIntegrer = async () => {
    if (!target) return;
    if (!form.nom.trim()) { setError("Le nom du produit est requis."); return; }
    setBusyId(target.id); setError(null); setSuccess(null);
    try {
      const res = await integrerProduitTemporaire(target.id, { nom: form.nom.trim(), reference: form.reference.trim() || undefined, prix_vente: form.prix_vente || undefined, seuil_alerte_stock: form.seuil_alerte_stock || "0", stock_initial: form.stock_initial || "0" });
      setSuccess(res.created ? `Produit "${form.nom.trim()}" intégré au catalogue.` : `Produit déjà intégré (lien conservé).`);
      setTarget(null); produits.refetch();
    } catch (e) { setError(getApiError(e).message); } finally { setBusyId(null); }
  };

  const handleIgnorer = async (p: ProduitTemporaire) => {
    if (!window.confirm(`Ignorer "${p.nom}" ? Il restera dans l'historique des factures.`)) return;
    setBusyId(p.id); setError(null); setSuccess(null);
    try { await ignorerProduitTemporaire(p.id); setSuccess(`"${p.nom}" ignoré.`); produits.refetch(); } catch (e) { setError(getApiError(e).message); } finally { setBusyId(null); }
  };

  if (produits.loading) return (<div className="space-y-6"><PageHeader title="Produits à intégrer" description="Produits libres facturés en attente d'intégration au catalogue." /><div className="overflow-hidden rounded-2xl border border-border bg-white shadow-sm"><TableSkeleton rows={6} columns={5} /></div></div>);
  if (produits.error) return <ErrorState message={produits.error} onRetry={produits.refetch} />;

  return (
    <div className="space-y-6">
      <PageHeader title="Produits à intégrer au catalogue" description="Produits libres facturés. Intégrez-les au catalogue ou ignorez-les (aucune création automatique)." actions={<Button type="button" variant="outline" onClick={produits.refetch}><RefreshCw className="h-4 w-4" />Actualiser</Button>} />
      {success && <Alert variant="success">{success}</Alert>}
      {error && <Alert variant="error">{error}</Alert>}

      <div className="overflow-hidden rounded-2xl border border-border bg-white shadow-sm">
        {items.length === 0 ? <div className="p-5"><EmptyState title="Aucun produit à intégrer" description="Les produits libres saisis lors d'une facturation apparaîtront ici." icon={<PackagePlus className="h-5 w-5" aria-hidden="true" />} /></div> : (
          <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-surface text-xs uppercase tracking-wide text-muted"><tr><th className="px-5 py-3 font-medium">Produit</th><th className="px-5 py-3 font-medium">Occurrences</th><th className="px-5 py-3 font-medium">Dernier prix</th><th className="px-5 py-3 font-medium">Dernière utilisation</th><th className="px-5 py-3 font-medium">Statut</th><th className="px-5 py-3 text-right font-medium">Actions</th></tr></thead><tbody className="divide-y divide-border">
            {items.map((p) => (
              <tr key={p.id} className="transition-colors hover:bg-surface/60">
                <td className="px-5 py-3 font-medium text-ink">{p.nom}</td>
                <td className="px-5 py-3 text-muted">{p.nombre_factures}</td>
                <td className="px-5 py-3 text-muted">{p.prix_utilise ?? "—"}</td>
                <td className="px-5 py-3 text-muted">{formatDate(p.date_derniere_utilisation, true)}</td>
                <td className="px-5 py-3"><Badge tone="warning">En attente</Badge></td>
                <td className="px-5 py-3"><div className="flex items-center justify-end gap-1">
                  <Button type="button" size="sm" disabled={busyId===p.id} onClick={()=>openIntegrer(p)}><Check className="h-4 w-4" />Intégrer</Button>
                  <Button type="button" variant="ghost" size="sm" disabled={busyId===p.id} onClick={()=>void handleIgnorer(p)}><X className="h-4 w-4" />Ignorer</Button>
                </div></td>
              </tr>
            ))}
          </tbody></table></div>
        )}
      </div>

      <Modal open={Boolean(target)} onClose={()=>setTarget(null)} title="Intégrer au catalogue" description={target ? `Créer un produit officiel à partir de "${target.nom}".` : undefined} size="md">
        <div className="space-y-4">
          <div><label className="block text-sm font-medium text-ink">Nom du produit</label><Input className="mt-1" value={form.nom} onChange={(e)=>setForm((f)=>({...f, nom:e.target.value}))} /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="block text-sm font-medium text-ink">Référence (optionnel)</label><Input className="mt-1" value={form.reference} onChange={(e)=>setForm((f)=>({...f, reference:e.target.value}))} placeholder="Auto si vide" /></div>
            <div><label className="block text-sm font-medium text-ink">Prix de vente</label><Input className="mt-1" type="number" min="0" step="0.01" value={form.prix_vente} onChange={(e)=>setForm((f)=>({...f, prix_vente:e.target.value}))} /></div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="block text-sm font-medium text-ink">Seuil alerte stock</label><Input className="mt-1" type="number" min="0" step="0.001" value={form.seuil_alerte_stock} onChange={(e)=>setForm((f)=>({...f, seuil_alerte_stock:e.target.value}))} /></div>
            <div><label className="block text-sm font-medium text-ink">Stock initial (optionnel)</label><Input className="mt-1" type="number" min="0" step="0.001" value={form.stock_initial} onChange={(e)=>setForm((f)=>({...f, stock_initial:e.target.value}))} /><p className="mt-1 text-xs text-muted">Laissez 0 pour ne pas créer de mouvement de stock.</p></div>
          </div>
          <p className="rounded-lg bg-surface px-3 py-2 text-xs text-muted">Le produit temporaire sera marqué comme intégré et lié au produit officiel. Les factures historiques ne changent pas.</p>
          <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={()=>setTarget(null)}>Annuler</Button>
            <Button type="button" onClick={()=>void handleIntegrer()} disabled={busyId===target?.id}>{busyId===target?.id?"Intégration...":"Créer dans le catalogue"}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default ProduitsTemporairesPage;
