import { useEffect, useMemo, useState } from "react";
import { Banknote, Eye, FileText, Plus, Printer, RefreshCw, Search, Trash2 } from "lucide-react";
import { useAllPages } from "../../../hooks/useAllPages";
import { getApiError } from "../../../services/apiError";
import { getAllClients } from "../../../services/clientService";
import {
  ajouterPaiementVente,
  annulerVente,
  createVente,
  getAllProduits,
  getAllVentes,
  getResumeDettesClient,
  getStatistiquesCommerce,
  getVentePaiements,
  ouvrirFacturePdf,
  rechercherProduitsSimilaires,
} from "../../../services/commerceService";
import type { ModePaiement, ModePaiementReel, PaiementVente, Produit, ProduitSimilaire, ResumeDettesClient, StatistiquesCommerce, Vente } from "../../../types/commerce";
import type { Client } from "../../../types/fournisseur";
import { Alert } from "../../../shared/ui/alert";
import { Badge } from "../../../shared/ui/badge";
import { Button } from "../../../shared/ui/button/button";
import { EmptyState } from "../../../shared/ui/empty-state";
import { ErrorState } from "../../../shared/ui/error-state";
import { Input } from "../../../shared/ui/input";
import { TableSkeleton } from "../../../shared/ui/loading";
import { Modal } from "../../../shared/ui/modal";
import { PageHeader } from "../../../shared/ui/page-header";
import { Pagination } from "../../../shared/ui/pagination";
import { Select } from "../../../shared/ui/select";
import { StatCard } from "../../../shared/ui/stat-card";
import { Textarea } from "../../../shared/ui/textarea";
import { useFournisseur } from "../context/fournisseurContextCore";
import { formatDate, formatMoney } from "../lib/format";
import { PrintPreviewModal } from "../../printing/components/PrintPreviewModal";
import { MODES_PAIEMENT, MODE_PAIEMENT_LABELS, VENTE_STATUS } from "../lib/commerceStatus";

const PAGE_SIZE = 10;

interface LigneVenteForm {
  type_ligne: "CATALOGUE" | "LIBRE";
  produit: string;
  unite: string;
  nom_libre: string;
  description_libre: string;
  quantite: string;
  prix_unitaire: string;
  remise: string;
}
const EMPTY_LIGNE: LigneVenteForm = { type_ligne: "CATALOGUE", produit: "", unite: "", nom_libre: "", description_libre: "", quantite: "1", prix_unitaire: "", remise: "0" };

export function VentesPage() {
  const ventes = useAllPages(getAllVentes);
  const produits = useAllPages(getAllProduits);
  const clients = useAllPages(getAllClients);
  const { abonnement } = useFournisseur();

  const [stats, setStats] = useState<StatistiquesCommerce | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsKey, setStatsKey] = useState(0);
  const [search, setSearch] = useState("");
  const [statutFilter, setStatutFilter] = useState("TOUS");
  const [paiementFilter, setPaiementFilter] = useState("TOUS");
  const [page, setPage] = useState(1);
  const [success, setSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [venteModalOpen, setVenteModalOpen] = useState(false);
  const [venteClient, setVenteClient] = useState("");
  const [clientOccasionnel, setClientOccasionnel] = useState({ nom: "", prenom: "", telephone: "", adresse: "" });
  const [venteLignes, setVenteLignes] = useState<LigneVenteForm[]>([{ ...EMPTY_LIGNE }]);
  const [venteMontantPaye, setVenteMontantPaye] = useState("0");
  const [venteModePaiement, setVenteModePaiement] = useState<ModePaiement>("CREDIT");
  const [venteCle, setVenteCle] = useState("");
  const [venteSaving, setVenteSaving] = useState(false);
  const [suggestions, setSuggestions] = useState<Record<number, ProduitSimilaire[]>>({});
  const [suggestionsLoading, setSuggestionsLoading] = useState<number | null>(null);

  const [detailVente, setDetailVente] = useState<Vente | null>(null);
  const [detailPaiements, setDetailPaiements] = useState<PaiementVente[]>([]);
  const [detailResume, setDetailResume] = useState<ResumeDettesClient | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [resumeClient, setResumeClient] = useState<ResumeDettesClient | null>(null);
  const [resumeLoading, setResumeLoading] = useState(false);
  const [paiementVente, setPaiementVente] = useState<Vente | null>(null);
  const [paiementMontant, setPaiementMontant] = useState("");
  const [paiementMode, setPaiementMode] = useState<ModePaiementReel>("ESPECES");
  const [paiementReference, setPaiementReference] = useState("");
  const [paiementCommentaire, setPaiementCommentaire] = useState("");
  const [paiementSaving, setPaiementSaving] = useState(false);
  const [pdfLoadingId, setPdfLoadingId] = useState<number | null>(null);
  const [printFactureId, setPrintFactureId] = useState<number | null>(null);

  useEffect(() => { let cancelled = false; getStatistiquesCommerce().then((v)=>{ if(!cancelled) setStats(v); }).catch(()=>{ if(!cancelled) setStats(null); }).finally(()=>{ if(!cancelled) setStatsLoading(false); }); return ()=>{ cancelled=true; }; }, [statsKey]);
  useEffect(() => { let cancelled=false; if(!venteModalOpen || !venteClient){ return ()=>{cancelled=true;}; } getResumeDettesClient(Number(venteClient)).then((r)=>{ if(!cancelled) setResumeClient(r); }).catch(()=>{ if(!cancelled) setResumeClient(null); }).finally(()=>{ if(!cancelled) setResumeLoading(false); }); return ()=>{ cancelled=true; }; }, [venteModalOpen, venteClient]);

  const venteItems = useMemo(() => ventes.data?.items ?? [], [ventes.data]);
  const produitItems = useMemo(() => produits.data?.items ?? [], [produits.data]);
  const clientItems = useMemo(() => clients.data?.items ?? [], [clients.data]);
  const devise = abonnement?.plan?.devise ?? abonnement?.abonnement?.devise ?? "FCFA";
  const canWrite = Boolean(abonnement?.est_actif);

  const venteTotal = useMemo(() => venteLignes.reduce((total, ligne) => { const q=Number(ligne.quantite); const p=Number(ligne.prix_unitaire); const r=Number(ligne.remise||0); if(!Number.isFinite(q)||!Number.isFinite(p)) return total; return total + Math.max(0, q*p - (Number.isFinite(r)?r:0)); }, 0), [venteLignes]);
  const venteReste = useMemo(() => Math.max(0, venteTotal - (Number(venteMontantPaye) || 0)), [venteTotal, venteMontantPaye]);
  const resumeActif = venteModalOpen && venteClient ? resumeClient : null;
  const resumeEnCours = venteModalOpen && venteClient && resumeLoading;
  const detteAvant = Number(resumeActif?.montant_total ?? 0);
  const detteApres = detteAvant + venteReste;
  const clientSelectionne = useMemo(() => clientItems.find((c) => String(c.id) === venteClient) ?? null, [clientItems, venteClient]);

  const refreshAll = () => { ventes.refetch(); produits.refetch(); clients.refetch(); setStatsLoading(true); setStatsKey((k)=>k+1); };
  const filteredVentes = useMemo(() => { const term = search.trim().toLowerCase(); return venteItems.filter((vente)=>{ if(statutFilter!=="TOUS" && vente.statut!==statutFilter) return false; if(paiementFilter==="PAYEES" && Number(vente.reste_a_payer)>0) return false; if(paiementFilter==="IMPAYEES" && Number(vente.reste_a_payer)<=0) return false; if(!term) return true; return vente.reference.toLowerCase().includes(term) || (vente.numero_facture??"").toLowerCase().includes(term) || vente.client_nom.toLowerCase().includes(term) || (vente.client_telephone??"").toLowerCase().includes(term); }); }, [venteItems, search, statutFilter, paiementFilter]);
  const totalPages = Math.max(1, Math.ceil(filteredVentes.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = filteredVentes.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const handleVenteClientChange = (clientId: string) => { setVenteClient(clientId); setResumeClient(null); setResumeLoading(Boolean(clientId)); if (clientId) setClientOccasionnel({nom:"",prenom:"",telephone:"",adresse:""}); };
  const openCreateVente = () => { setVenteClient(""); setClientOccasionnel({nom:"",prenom:"",telephone:"",adresse:""}); setResumeClient(null); setResumeLoading(false); setVenteLignes([{...EMPTY_LIGNE}]); setVenteMontantPaye("0"); setVenteModePaiement("CREDIT"); setVenteCle(typeof crypto!=="undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `facture-${Date.now()}`); setSuggestions({}); setVenteModalOpen(true); };

  const resetLigneCatalogue = (produitId: string): LigneVenteForm => { const produit = produitItems.find((i)=>String(i.id)===produitId); const base = produit?.unites.find((u)=>u.est_base) ?? produit?.unites[0]; return { ...EMPTY_LIGNE, type_ligne:"CATALOGUE", produit: produitId, unite: base ? String(base.id) : "", quantite:"1", prix_unitaire: base?.prix_effectif ?? produit?.prix_vente ?? "", remise:"0" }; };
  const updateLigne = (index:number, patch: Partial<LigneVenteForm>) => setVenteLignes((lignes)=>lignes.map((l,i)=> i===index ? {...l, ...patch} : l));

  const chargerSuggestions = async (index:number, nom:string) => {
    const value = nom.trim();
    if (value.length < 2) { setSuggestions((s)=>({ ...s, [index]: [] })); return; }
    setSuggestionsLoading(index);
    try { const result = await rechercherProduitsSimilaires(value); setSuggestions((s)=>({ ...s, [index]: result })); } catch { setSuggestions((s)=>({ ...s, [index]: [] })); } finally { setSuggestionsLoading((cur)=>cur===index?null:cur); }
  };

  const utiliserProduitSimilaire = (index:number, p:ProduitSimilaire) => {
    setVenteLignes((lignes)=>lignes.map((l,i)=> i===index ? { ...EMPTY_LIGNE, type_ligne:"CATALOGUE", produit:String(p.id), unite:p.unite_id?String(p.unite_id):"", quantite:l.quantite||"1", prix_unitaire:p.prix_effectif || p.prix_vente || "", remise:l.remise||"0" } : l));
    setSuggestions((s)=>({ ...s, [index]: [] }));
  };

  const handleSaveVente = async () => {
    const montantPaye = Number(venteMontantPaye) || 0;
    const lignesValides = venteLignes.filter((l)=> l.type_ligne === "LIBRE" ? l.nom_libre.trim() && Number(l.quantite)>0 : (l.produit && l.unite && Number(l.quantite)>0));
    if (!venteClient && !clientOccasionnel.nom.trim() && !clientOccasionnel.prenom.trim() && !clientOccasionnel.telephone.trim()) { setActionError("Sélectionnez un client existant ou saisissez un client occasionnel."); return; }
    if (lignesValides.length === 0) { setActionError("Ajoutez au moins une ligne."); return; }
    if (venteTotal <= 0) { setActionError("Le montant total doit être supérieur à 0."); return; }
    if (montantPaye > venteTotal) { setActionError("Le montant payé ne peut pas dépasser le total."); return; }
    if (montantPaye > 0 && venteModePaiement === "CREDIT") { setActionError("Choisissez un moyen de paiement réel lorsque le montant payé est supérieur à 0."); return; }
    if (montantPaye === 0 && venteModePaiement !== "CREDIT") { setActionError("Une facture sans paiement immédiat doit utiliser le mode Crédit."); return; }

    setVenteSaving(true); setActionError(null); setSuccess(null);
    try {
      const vente = await createVente({
        client: venteClient ? Number(venteClient) : null,
        client_occasionnel: venteClient ? undefined : clientOccasionnel,
        montant_paye: venteMontantPaye || "0",
        mode_paiement: venteModePaiement,
        cle_idempotence: venteCle || undefined,
        lignes: lignesValides.map((ligne) => ligne.type_ligne === "LIBRE"
          ? { type_ligne: "LIBRE" as const, nom_produit: ligne.nom_libre.trim(), description: ligne.description_libre.trim(), quantite: ligne.quantite, prix_unitaire: ligne.prix_unitaire || "0", remise: ligne.remise || "0" }
          : { type_ligne: "CATALOGUE" as const, produit: Number(ligne.produit), unite: Number(ligne.unite), quantite: ligne.quantite, prix_unitaire: ligne.prix_unitaire || undefined, remise: ligne.remise || "0" }),
      });
      const detteMsg = detteApres > 0 ? ` Dette totale du client après cette facture : ${formatMoney(String(detteApres), devise)}.` : "";
      setSuccess(`Facture ${vente.numero_facture ?? vente.reference} créée.${detteMsg}`);
      setVenteModalOpen(false); refreshAll();
    } catch (error) { setActionError(getApiError(error).message); } finally { setVenteSaving(false); }
  };

  const handleAnnulerVente = async (vente: Vente) => { if (!window.confirm(`Annuler la facture ${vente.reference} ?`)) return; setActionError(null); setSuccess(null); try { await annulerVente(vente.id); setSuccess(`La facture ${vente.reference} a été annulée.`); setDetailVente(null); refreshAll(); } catch (error) { setActionError(getApiError(error).message); } };
  const openDetail = async (vente: Vente) => { setDetailVente(vente); setDetailPaiements([]); setDetailResume(null); setDetailLoading(true); try { const [paiements, resume] = await Promise.allSettled([getVentePaiements(vente.id), vente.client ? getResumeDettesClient(vente.client) : Promise.resolve(null)]); if (paiements.status === "fulfilled") setDetailPaiements(paiements.value.items); else setActionError(getApiError(paiements.reason).message); if (resume.status === "fulfilled") setDetailResume(resume.value as ResumeDettesClient | null); } finally { setDetailLoading(false); } };
  const openPaiement = (vente: Vente) => { setPaiementMontant(vente.reste_a_payer); setPaiementMode(vente.mode_paiement === "CREDIT" ? "ESPECES" : (vente.mode_paiement as ModePaiementReel)); setPaiementReference(""); setPaiementCommentaire(""); setPaiementVente(vente); };
  const handlePaiement = async () => { if (!paiementVente) return; setPaiementSaving(true); setActionError(null); setSuccess(null); try { await ajouterPaiementVente(paiementVente.id, { montant: paiementMontant, mode_paiement: paiementMode, reference_transaction: paiementReference.trim(), commentaire: paiementCommentaire.trim() }); setSuccess(`Paiement de ${formatMoney(paiementMontant, devise)} enregistré sur ${paiementVente.reference}.`); setPaiementVente(null); refreshAll(); } catch (error) { setActionError(getApiError(error).message); } finally { setPaiementSaving(false); } };
  const handleOpenPdf = async (vente: Vente) => { if (!vente.facture_id) return; setPdfLoadingId(vente.id); setActionError(null); try { await ouvrirFacturePdf(vente.facture_id); } catch (error) { setActionError(getApiError(error).message); } finally { setPdfLoadingId(null); } };

  const loading = ventes.loading || produits.loading || clients.loading;
  const error = ventes.error ?? produits.error ?? clients.error;
  if (loading) return (<div className="space-y-6"><PageHeader title="Vente rapide / Facturation" description="Créez une facture sans impacter le stock." /><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({length:4}).map((_,i)=><div key={i} className="h-28 animate-pulse rounded-2xl border border-border bg-white" />)}</div><div className="overflow-hidden rounded-2xl border border-border bg-white shadow-sm"><TableSkeleton rows={7} columns={6} /></div></div>);
  if (error) return <ErrorState message={error} onRetry={refreshAll} />;

  return (
    <div className="space-y-6">
      <PageHeader title="Vente rapide / Facturation" description="Facturation simple et flexible, sans mouvement de stock." actions={<div className="flex flex-wrap items-center gap-2"><Button type="button" variant="outline" onClick={refreshAll}><RefreshCw className="h-4 w-4" />Actualiser</Button><Button type="button" onClick={openCreateVente} disabled={!canWrite}><Plus className="h-4 w-4" />Nouvelle facture</Button></div>} />
      {!canWrite && <Alert variant="warning" title="Abonnement inactif">La consultation reste disponible, mais la facturation est désactivée.</Alert>}
      {success && <Alert variant="success">{success}</Alert>}
      {actionError && <Alert variant="error">{actionError}</Alert>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Factures / ventes" value={statsLoading ? "..." : (stats?.ventes.nombre ?? 0)} hint={`${stats?.ventes.nombre_clients_acheteurs ?? 0} client(s) acheteur(s)`} icon={<FileText className="h-4 w-4" aria-hidden="true" />} tone="brand" />
        <StatCard label="Montant total" value={formatMoney(stats?.ventes.montant_total, devise)} hint="Total validé" icon={<Banknote className="h-4 w-4" aria-hidden="true" />} tone="success" />
        <StatCard label="Encaissé" value={formatMoney(stats?.ventes.montant_encaisse, devise)} hint="Paiements reçus" icon={<Banknote className="h-4 w-4" aria-hidden="true" />} tone="brand" />
        <StatCard label="Créances" value={formatMoney(stats?.ventes.creances, devise)} hint={`${stats?.dettes.nombre_ouvertes ?? 0} dette(s)`} icon={<FileText className="h-4 w-4" aria-hidden="true" />} tone="danger" />
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-white shadow-sm">
        <div className="grid gap-3 border-b border-border px-4 py-4 sm:grid-cols-[1fr_auto_auto]">
          <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" /><Input type="search" value={search} onChange={(e)=>{ setSearch(e.target.value); setPage(1); }} placeholder="Référence, facture, client ou téléphone..." className="pl-9" aria-label="Rechercher" /></div>
          <Select value={statutFilter} onChange={(e)=>{ setStatutFilter(e.target.value); setPage(1); }} aria-label="Filtrer par statut" className="sm:w-44"><option value="TOUS">Tous les statuts</option><option value="VALIDEE">Validées</option><option value="ANNULEE">Annulées</option></Select>
          <Select value={paiementFilter} onChange={(e)=>{ setPaiementFilter(e.target.value); setPage(1); }} aria-label="Filtrer par paiement" className="sm:w-44"><option value="TOUS">Tous les paiements</option><option value="PAYEES">Soldées</option><option value="IMPAYEES">Avec reste</option></Select>
        </div>
        {pageItems.length === 0 ? <div className="p-5"><EmptyState title="Aucune facture" description="Les factures créées apparaîtront ici." icon={<FileText className="h-5 w-5" aria-hidden="true" />} action={canWrite ? <Button type="button" onClick={openCreateVente}><Plus className="h-4 w-4" />Nouvelle facture</Button> : undefined} /></div> : (
          <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-surface text-xs uppercase tracking-wide text-muted"><tr><th className="px-5 py-3 font-medium">Facture</th><th className="px-5 py-3 font-medium">Client</th><th className="px-5 py-3 font-medium">Total</th><th className="px-5 py-3 font-medium">Reste</th><th className="px-5 py-3 font-medium">Paiement</th><th className="px-5 py-3 font-medium">Date</th><th className="px-5 py-3 text-right font-medium">Actions</th></tr></thead><tbody className="divide-y divide-border">
            {pageItems.map((vente)=>{ const config=VENTE_STATUS[vente.statut]; const annulee=vente.statut==="ANNULEE"; const soldee=!annulee && Number(vente.reste_a_payer)<=0; return (
              <tr key={vente.id} className="transition-colors hover:bg-surface/60">
                <td className="px-5 py-3"><p className="font-medium text-ink">{vente.reference}</p><p className="text-xs text-muted">{vente.numero_facture ?? "Facture non émise"}</p></td>
                <td className="px-5 py-3"><p className="font-medium text-ink">{vente.client_nom}</p><p className="text-xs text-muted">{vente.client_telephone || "—"}{vente.type_client === "OCCASIONNEL" ? " · Occasionnel" : vente.client_compte_active === false ? " · Non activé" : ""}</p></td>
                <td className="whitespace-nowrap px-5 py-3 font-medium text-ink">{formatMoney(vente.montant_total, devise)}</td>
                <td className="whitespace-nowrap px-5 py-3"><span className={soldee ? "text-emerald-700" : "font-medium text-red-600"}>{formatMoney(vente.reste_a_payer, devise)}</span></td>
                <td className="px-5 py-3"><div className="flex flex-col gap-1"><Badge tone={annulee ? "neutral" : soldee ? "success" : "warning"}>{annulee ? "Annulée" : soldee ? "Soldée" : "Reste dû"}</Badge><span className="text-[11px] text-muted">{MODE_PAIEMENT_LABELS[vente.mode_paiement]}</span></div></td>
                <td className="whitespace-nowrap px-5 py-3 text-muted">{formatDate(vente.date_creation, true)}</td>
                <td className="px-5 py-3"><div className="flex flex-wrap items-center justify-end gap-1"><Button type="button" variant="ghost" size="sm" onClick={()=>openDetail(vente)}><Eye className="h-4 w-4" /></Button>{!soldee && !annulee && <Button type="button" variant="ghost" size="sm" disabled={!canWrite} onClick={()=>openPaiement(vente)}><Banknote className="h-4 w-4" />Paiement</Button>}{vente.facture_id && <Button type="button" variant="ghost" size="sm" onClick={()=>setPrintFactureId(vente.facture_id)}><Printer className="h-4 w-4" />Imprimer</Button>}{vente.facture_id && <Button type="button" variant="ghost" size="sm" disabled={pdfLoadingId===vente.id} onClick={()=>handleOpenPdf(vente)}><FileText className="h-4 w-4" />{pdfLoadingId===vente.id?"...":"PDF"}</Button>}<Badge tone={config.tone}>{config.label}</Badge></div></td>
              </tr>); })}
          </tbody></table></div>)}
        <Pagination page={currentPage} totalPages={totalPages} totalItems={filteredVentes.length} pageSize={PAGE_SIZE} itemLabel="factures" onPageChange={setPage} />
      </div>

      <Modal open={venteModalOpen} onClose={() => setVenteModalOpen(false)} title="Nouvelle facture (vente rapide)" description="Facturation uniquement : aucun mouvement de stock ne sera effectué." size="xl">
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="vente-client" className="block text-sm font-medium text-ink">Client (compte existant)</label>
              <Select id="vente-client" value={venteClient} onChange={(e) => { handleVenteClientChange(e.target.value); }} className="mt-1">
                <option value="">Client occasionnel / saisir manuellement...</option>
                {clientItems.map((client: Client) => (
                  <option key={client.id} value={client.id}>{client.nom} {client.prenom} — {client.telephone}{client.compte_active ? "" : " (non activé)"}</option>
                ))}
              </Select>
              {clientSelectionne && <p className="mt-1 text-xs text-muted">Statut: <span className={clientSelectionne.compte_active ? "text-emerald-700" : "text-amber-700"}>{clientSelectionne.compte_active ? "Compte activé" : "Compte non activé (facturation autorisée)"}</span></p>}
            </div>
            <div>
              <label htmlFor="vente-mode" className="block text-sm font-medium text-ink">Mode de paiement</label>
              <Select id="vente-mode" value={venteModePaiement} onChange={(e) => setVenteModePaiement(e.target.value as ModePaiement)} className="mt-1">
                {MODES_PAIEMENT.filter((mode) => mode.value !== "CREDIT" || Number(venteMontantPaye) === 0).map((mode) => (<option key={mode.value} value={mode.value}>{mode.label}</option>))}
              </Select>
            </div>
          </div>

          {!venteClient && (
            <div className="rounded-xl border border-border bg-surface p-3">
              <p className="mb-2 text-sm font-medium text-ink">Client occasionnel (sans compte KLARO)</p>
              <div className="grid gap-2 sm:grid-cols-2">
                <Input placeholder="Prénom" value={clientOccasionnel.prenom} onChange={(e)=>setClientOccasionnel(v=>({...v, prenom:e.target.value}))} />
                <Input placeholder="Nom" value={clientOccasionnel.nom} onChange={(e)=>setClientOccasionnel(v=>({...v, nom:e.target.value}))} />
                <Input placeholder="Téléphone" value={clientOccasionnel.telephone} onChange={(e)=>setClientOccasionnel(v=>({...v, telephone:e.target.value}))} />
                <Input placeholder="Adresse (facultatif)" value={clientOccasionnel.adresse} onChange={(e)=>setClientOccasionnel(v=>({...v, adresse:e.target.value}))} />
              </div>
            </div>
          )}

          {clientSelectionne && <p className="rounded-xl bg-surface px-3 py-2 text-xs text-muted">Client : <span className="font-medium text-ink">{clientSelectionne.nom} {clientSelectionne.prenom}</span> — {clientSelectionne.telephone} — Solde dû : <span className="font-medium text-ink">{formatMoney(clientSelectionne.solde_du, devise)}</span></p>}

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-border bg-surface p-3"><p className="text-xs uppercase tracking-wide text-muted">Valeur de la facture</p><p className="mt-1 font-semibold text-ink">{formatMoney(String(venteTotal), devise)}</p></div>
            <div className="rounded-xl border border-border bg-surface p-3"><p className="text-xs uppercase tracking-wide text-muted">Dette avant</p><p className="mt-1 font-semibold text-ink">{resumeEnCours ? "..." : formatMoney(String(detteAvant), devise)}</p><p className="mt-1 text-xs text-muted">{venteClient ? `${resumeActif?.nombre_dettes ?? 0} dette(s) en cours` : "Client occasionnel / non sélectionné"}</p></div>
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3"><p className="text-xs uppercase tracking-wide text-amber-800">Dette après</p><p className="mt-1 font-semibold text-amber-900">{formatMoney(String(detteApres), devise)}</p><p className="mt-1 text-xs text-amber-800">Ancienne dette + reste à payer</p></div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-ink">Lignes de facture</p>
              <div className="flex gap-2"><Button type="button" variant="outline" size="sm" onClick={() => setVenteLignes((l) => [...l, { ...EMPTY_LIGNE, type_ligne: "CATALOGUE" }])}><Plus className="h-4 w-4" />Produit catalogue</Button><Button type="button" variant="outline" size="sm" onClick={() => setVenteLignes((l) => [...l, { ...EMPTY_LIGNE, type_ligne: "LIBRE", unite:"", produit:"" }])}><Plus className="h-4 w-4" />Produit libre</Button></div>
            </div>

            {venteLignes.map((ligne, index) => {
              const produit = produitItems.find((item) => String(item.id) === ligne.produit);
              const unites = produit?.unites ?? [];
              const ligneTotal = Math.max(0, (Number(ligne.quantite)||0) * (Number(ligne.prix_unitaire)||0) - (Number(ligne.remise)||0));
              const ligneSuggestions = suggestions[index] ?? [];
              return (
                <div key={index} className="rounded-xl border border-border p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium uppercase tracking-wide text-muted">{ligne.type_ligne === "LIBRE" ? "Produit libre (hors catalogue)" : "Produit catalogue"}</span>
                    <div className="flex items-center gap-2">
                      <Select value={ligne.type_ligne} onChange={(e)=>{ const t=e.target.value as "CATALOGUE"|"LIBRE"; updateLigne(index, t==="LIBRE" ? { type_ligne:t, produit:"", unite:"", nom_libre:"", description_libre:"", prix_unitaire:"", remise:ligne.remise||"0" } : { ...EMPTY_LIGNE, type_ligne:t, quantite: ligne.quantite, remise: ligne.remise||"0" }); setSuggestions((s)=>({...s,[index]:[]})); }} className="h-8 w-44 text-xs">
                        <option value="CATALOGUE">Catalogue</option>
                        <option value="LIBRE">Produit libre</option>
                      </Select>
                      <Button type="button" variant="ghost" size="sm" disabled={venteLignes.length === 1} onClick={() => setVenteLignes((lignes) => lignes.filter((_, i) => i !== index))}><Trash2 className="h-4 w-4 text-red-500" /></Button>
                    </div>
                  </div>

                  {ligne.type_ligne === "CATALOGUE" ? (
                    <div className="grid gap-2 sm:grid-cols-[2fr_1fr_1fr_1fr_1fr]">
                      <Select value={ligne.produit} onChange={(e) => setVenteLignes((lignes)=>lignes.map((item,i)=> i===index ? resetLigneCatalogue(e.target.value) : item))} aria-label="Produit">
                        <option value="">Produit...</option>
                        {produitItems.map((item: Produit) => (<option key={item.id} value={item.id}>{item.nom} ({item.unite_base})</option>))}
                      </Select>
                      <Select value={ligne.unite} onChange={(e)=>{ const uniteId=e.target.value; const unite=unites.find((u)=>String(u.id)===uniteId); updateLigne(index,{ unite: uniteId, prix_unitaire: unite?.prix_effectif ?? ligne.prix_unitaire }); }} aria-label="Unité" disabled={unites.length===0}>
                        <option value="">Unité...</option>
                        {unites.map((unite) => (<option key={unite.id} value={unite.id}>{unite.nom}</option>))}
                      </Select>
                      <Input type="number" min="0.001" step="0.001" value={ligne.quantite} onChange={(e)=>updateLigne(index,{quantite:e.target.value})} placeholder="Quantité" />
                      <Input type="number" min="0" step="0.01" value={ligne.prix_unitaire} onChange={(e)=>updateLigne(index,{prix_unitaire:e.target.value})} placeholder="Prix unitaire" />
                      <Input type="number" min="0" step="0.01" value={ligne.remise} onChange={(e)=>updateLigne(index,{remise:e.target.value})} placeholder="Remise" />
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="grid gap-2 sm:grid-cols-2">
                        <Input value={ligne.nom_libre} onChange={(e)=>{ updateLigne(index,{nom_libre:e.target.value}); }} onBlur={(e)=>void chargerSuggestions(index, e.target.value)} placeholder="Nom du produit (obligatoire)" />
                        <Input value={ligne.description_libre} onChange={(e)=>updateLigne(index,{description_libre:e.target.value})} placeholder="Description (facultatif)" />
                      </div>
                      <div className="grid gap-2 sm:grid-cols-3">
                        <Input type="number" min="0.001" step="0.001" value={ligne.quantite} onChange={(e)=>updateLigne(index,{quantite:e.target.value})} placeholder="Quantité" />
                        <Input type="number" min="0" step="0.01" value={ligne.prix_unitaire} onChange={(e)=>updateLigne(index,{prix_unitaire:e.target.value})} placeholder="Prix unitaire" />
                        <Input type="number" min="0" step="0.01" value={ligne.remise} onChange={(e)=>updateLigne(index,{remise:e.target.value})} placeholder="Remise" />
                      </div>
                      {(suggestionsLoading === index || ligneSuggestions.length > 0) && (
                        <div className="rounded-lg border border-amber-200 bg-amber-50 p-2">
                          <p className="text-xs font-medium text-amber-900">Produits similaires trouvés dans votre catalogue</p>
                          {suggestionsLoading === index ? <p className="mt-1 text-xs text-amber-800">Recherche...</p> : (
                            <div className="mt-2 space-y-1">
                              {ligneSuggestions.map((sug) => (
                                <div key={sug.id} className="flex items-center justify-between gap-2 rounded-md bg-white px-2 py-1 text-xs">
                                  <span className="text-ink">{sug.nom} <span className="text-muted">({sug.reference})</span></span>
                                  <Button type="button" variant="ghost" size="sm" onClick={()=>utiliserProduitSimilaire(index, sug)}>Utiliser</Button>
                                </div>
                              ))}
                              <p className="text-[11px] text-amber-800">Vous pouvez ignorer ces suggestions et conserver le produit libre.</p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between text-xs text-muted">
                    <span>{ligne.type_ligne === "LIBRE" ? "Ce produit sera enregistré comme produit à intégrer (sans création catalogue automatique)." : (produit ? `Produit sélectionné: ${produit.nom}` : "Sélectionnez un produit du catalogue.")}</span>
                    <span className="font-medium text-ink">Total ligne: {formatMoney(String(ligneTotal), devise)}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="vente-montant-paye" className="block text-sm font-medium text-ink">Montant payé immédiatement</label>
              <Input id="vente-montant-paye" type="number" min="0" step="0.01" value={venteMontantPaye} onChange={(e)=>{ const v=e.target.value; setVenteMontantPaye(v); if(Number(v)===0) setVenteModePaiement("CREDIT"); else if(venteModePaiement==="CREDIT") setVenteModePaiement("ESPECES"); }} className="mt-1" />
              <p className="mt-1 text-xs text-muted">Laisser 0 pour enregistrer une facture à crédit.</p>
            </div>
            <div className="rounded-xl border border-border bg-surface p-3 text-sm">
              <div className="flex items-center justify-between"><span className="text-muted">Total</span><span className="font-semibold text-ink">{formatMoney(String(venteTotal), devise)}</span></div>
              <div className="mt-1 flex items-center justify-between"><span className="text-muted">Payé</span><span className="font-medium text-emerald-700">{formatMoney(venteMontantPaye || "0", devise)}</span></div>
              <div className="mt-1 flex items-center justify-between"><span className="text-muted">Reste</span><span className="font-medium text-red-600">{formatMoney(String(venteReste), devise)}</span></div>
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={() => setVenteModalOpen(false)} disabled={venteSaving}>Annuler</Button>
            <Button type="button" onClick={handleSaveVente} disabled={venteSaving || venteTotal <= 0}>{venteSaving ? "Validation..." : "Valider la facture"}</Button>
          </div>
        </div>
      </Modal>

      <Modal open={Boolean(detailVente)} onClose={() => setDetailVente(null)} title="Détail de la facture" description={detailVente?.reference} size="lg">
        {detailVente && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-border p-3"><p className="text-xs uppercase tracking-wide text-muted">Client</p><p className="mt-1 font-medium text-ink">{detailVente.client_nom}</p><p className="text-sm text-muted">{detailVente.client_telephone || "—"}</p>{detailVente.type_client === "OCCASIONNEL" && <p className="text-xs text-amber-700">Client occasionnel</p>}</div>
              <div className="rounded-xl border border-border p-3"><p className="text-xs uppercase tracking-wide text-muted">Facture</p><p className="mt-1 font-medium text-ink">{detailVente.numero_facture || "—"}</p><p className="text-sm text-muted">{formatDate(detailVente.date_creation, true)}</p></div>
            </div>
            <div className="overflow-hidden rounded-xl border border-border"><table className="w-full text-left text-sm"><thead className="bg-surface text-xs uppercase tracking-wide text-muted"><tr><th className="px-4 py-2 font-medium">Produit</th><th className="px-4 py-2 font-medium">Qté</th><th className="px-4 py-2 font-medium">Prix</th><th className="px-4 py-2 font-medium">Remise</th><th className="px-4 py-2 font-medium">Total</th></tr></thead><tbody className="divide-y divide-border">{detailVente.lignes.map((ligne)=>(<tr key={ligne.id}><td className="px-4 py-2 text-ink">{ligne.nom_produit}{ligne.description ? <span className="block text-xs text-muted">{ligne.description}</span> : null}{ligne.type_ligne==="LIBRE" ? <span className="ml-2 text-[10px] text-amber-700">(libre)</span> : null}</td><td className="px-4 py-2 text-muted">{ligne.quantite} {ligne.unite_nom}</td><td className="px-4 py-2 text-muted">{formatMoney(ligne.prix_unitaire, devise)}</td><td className="px-4 py-2 text-muted">{formatMoney(ligne.remise || "0", devise)}</td><td className="px-4 py-2 font-medium text-ink">{formatMoney(ligne.sous_total, devise)}</td></tr>))}</tbody></table></div>
            <div className="grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-surface p-3"><p className="text-xs text-muted">Total</p><p className="mt-1 font-semibold text-ink">{formatMoney(detailVente.montant_total, devise)}</p></div><div className="rounded-xl bg-surface p-3"><p className="text-xs text-muted">Payé</p><p className="mt-1 font-semibold text-emerald-700">{formatMoney(detailVente.montant_paye, devise)}</p></div><div className="rounded-xl bg-surface p-3"><p className="text-xs text-muted">Reste</p><p className="mt-1 font-semibold text-red-600">{formatMoney(detailVente.reste_a_payer, devise)}</p></div></div>
            {detailVente.client && <div className="rounded-xl border border-border bg-white p-3"><p className="text-xs font-medium uppercase tracking-wide text-muted">Dette client</p><p className="mt-2 text-sm text-ink">{detailLoading ? "..." : `${formatMoney(String(detailResume?.montant_total ?? 0), devise)} (${detailResume?.nombre_dettes ?? 0} dette(s))`}</p></div>}
            <div><p className="text-sm font-medium text-ink">Paiements</p>{detailLoading ? <TableSkeleton rows={2} columns={3} /> : detailPaiements.length === 0 ? <p className="mt-2 text-sm text-muted">Aucun paiement enregistré.</p> : <ul className="mt-2 divide-y divide-border rounded-xl border border-border">{detailPaiements.map((paiement)=>(<li key={paiement.id} className="flex items-center justify-between gap-3 px-4 py-2 text-sm"><span className="text-muted">{formatDate(paiement.date_creation,true)} — {MODE_PAIEMENT_LABELS[paiement.mode_paiement]}</span><span className="font-medium text-ink">{formatMoney(paiement.montant, devise)}</span></li>))}</ul>}</div>
            <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">{detailVente.statut === "VALIDEE" && Number(detailVente.montant_paye) === 0 && <Button type="button" variant="destructive" onClick={()=>handleAnnulerVente(detailVente)}>Annuler la facture</Button>}{detailVente.facture_id && <Button type="button" variant="outline" onClick={()=>handleOpenPdf(detailVente)} disabled={pdfLoadingId===detailVente.id}><FileText className="h-4 w-4" />{pdfLoadingId===detailVente.id?"Ouverture...":"Ouvrir la facture"}</Button>}</div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(paiementVente)} onClose={() => setPaiementVente(null)} title="Enregistrer un paiement" description={paiementVente ? `${paiementVente.reference} — reste ${formatMoney(paiementVente.reste_a_payer, devise)}` : undefined} size="sm">
        <div className="space-y-4">
          <div><label htmlFor="paiement-montant" className="block text-sm font-medium text-ink">Montant</label><Input id="paiement-montant" type="number" min="0.01" step="0.01" value={paiementMontant} onChange={(e)=>setPaiementMontant(e.target.value)} className="mt-1" /></div>
          <div><label htmlFor="paiement-mode" className="block text-sm font-medium text-ink">Mode de paiement</label><Select id="paiement-mode" value={paiementMode} onChange={(e)=>setPaiementMode(e.target.value as ModePaiementReel)} className="mt-1">{MODES_PAIEMENT.filter((m)=>m.value!=="CREDIT").map((mode)=>(<option key={mode.value} value={mode.value}>{mode.label}</option>))}</Select></div>
          <div><label htmlFor="paiement-reference" className="block text-sm font-medium text-ink">Référence transaction</label><Input id="paiement-reference" value={paiementReference} onChange={(e)=>setPaiementReference(e.target.value)} className="mt-1" placeholder="Optionnel" /></div>
          <div><label htmlFor="paiement-commentaire" className="block text-sm font-medium text-ink">Commentaire</label><Textarea id="paiement-commentaire" value={paiementCommentaire} onChange={(e)=>setPaiementCommentaire(e.target.value)} className="mt-1" /></div>
          <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end"><Button type="button" variant="outline" onClick={()=>setPaiementVente(null)}>Annuler</Button><Button type="button" onClick={handlePaiement} disabled={paiementSaving || Number(paiementMontant) <= 0}>{paiementSaving ? "Enregistrement..." : "Enregistrer le paiement"}</Button></div>
        </div>
      </Modal>
      <PrintPreviewModal open={printFactureId !== null} factureId={printFactureId} onClose={() => setPrintFactureId(null)} />
    </div>
  );
}

  // Print modal mounted at page level
// NOTE: rendered inside component return via fragment is not possible here; handled below
export default VentesPage;
