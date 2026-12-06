import { useEffect, useMemo, useRef, useState } from "react";
import {
  downloadCompanyDocument,
  getListCompanyDocumentsQueryKey,
  getListCompanyMessagesQueryKey,
  useCreateCompanyDocument,
  useCreateCompanyMessage,
  useCreateDocumentUploadUrl,
  useListCompanies,
  useListCompanyDocuments,
  useListCompanyMessages,
  useReviewCompanyDocument,
} from "@workspace/api-client-react";
import type { CompanyDocument } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import AppLayout from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { exportPdf } from "@/lib/exportPdf";
import {
  BadgeCheck, Building2, CalendarDays, Check, ChevronDown, ChevronRight,
  Clock3, Download, FileArchive, FileCheck2, FileClock, FilePlus2, FileText,
  FolderOpen, LockKeyhole, MessageCircle, MessageSquareText, Paperclip, RefreshCw,
  Search, Send, ShieldCheck, TriangleAlert, UploadCloud, X,
} from "lucide-react";

type PortalRole = "client" | "accountant";
type Category = "fiscal" | "contabil" | "trabalhista" | "societario" | "financeiro" | "outros";
type Status = "pending_review" | "approved" | "needs_changes";
type CompanyChoice = { id: number; name: string };
type DocumentWithNames = CompanyDocument & {
  uploadedByName?: string | null;
  reviewedByName?: string | null;
};

const categoryLabels: Record<Category, string> = {
  fiscal: "Fiscal", contabil: "Contábil", trabalhista: "Trabalhista",
  societario: "Societário", financeiro: "Financeiro", outros: "Outros",
};
const statusLabels: Record<Status, string> = {
  pending_review: "Em análise", approved: "Aprovado", needs_changes: "Ajustes solicitados",
};
const categoryOptions = Object.entries(categoryLabels) as [Category, string][];
const statusOptions = Object.entries(statusLabels) as [Status, string][];
const accepted = ".pdf,.png,.jpg,.jpeg,.docx,.xlsx,.csv";
const mimeByExtension: Record<string, string> = {
  pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", csv: "text/csv",
};
const statusStyle: Record<Status, string> = {
  pending_review: "border-amber-200 bg-amber-50 text-amber-800",
  approved: "border-emerald-200 bg-emerald-50 text-emerald-800",
  needs_changes: "border-rose-200 bg-rose-50 text-rose-800",
};

const formatDateTime = (value?: string | null) => value
  ? new Date(value).toLocaleString("pt-BR", { dateStyle: "medium", timeStyle: "short" })
  : "—";
const formatSize = (size: number) => size < 1024 * 1024
  ? `${Math.max(1, Math.round(size / 1024))} KB`
  : `${(size / 1024 / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;

function DocumentState({ status }: { status: string }) {
  const key = status as Status;
  const Icon = key === "approved" ? BadgeCheck : key === "needs_changes" ? TriangleAlert : Clock3;
  return <Badge variant="outline" className={`gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 font-medium ${statusStyle[key] ?? "border-slate-200 bg-slate-50 text-slate-700"}`} data-testid={`status-document-${status}`}>
    <Icon size={13} />{statusLabels[key] ?? status}
  </Badge>;
}

function UploadDialog({
  open, onOpenChange, companyId, replacing, onUploaded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: number;
  replacing: CompanyDocument | null;
  onUploaded: () => void;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const requestUpload = useCreateDocumentUploadUrl();
  const createDocument = useCreateCompanyDocument();
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<Category>("fiscal");
  const [referencePeriod, setReferencePeriod] = useState("");
  const [description, setDescription] = useState("");
  const [uploading, setUploading] = useState(false);
  const uploadLock = useRef(false);
  const busy = uploading || requestUpload.isPending || createDocument.isPending;
  useEffect(() => {
    if (!open) return;
    setFile(null);
    setTitle(replacing?.title ?? "");
    setCategory(replacing?.category ?? "fiscal");
    setReferencePeriod(replacing?.referencePeriod ?? "");
    setDescription(replacing?.description ?? "");
  }, [open, replacing?.id]);
  const reset = () => {
    setFile(null); setTitle(""); setCategory("fiscal"); setReferencePeriod(""); setDescription("");
  };

  const handleFile = (selected?: File) => {
    if (!selected) return;
    const extension = selected.name.split(".").pop()?.toLowerCase() ?? "";
    if (!Object.hasOwn(mimeByExtension, extension)) {
      toast({ title: "Formato não suportado", description: "Envie PDF, PNG, JPG, DOCX, XLSX ou CSV.", variant: "destructive" });
      return;
    }
    if (selected.size < 1 || selected.size > 15 * 1024 * 1024) {
      toast({ title: "Arquivo acima do limite", description: "O tamanho máximo permitido é 15 MB.", variant: "destructive" });
      return;
    }
    setFile(selected);
    if (!title.trim()) setTitle(replacing?.title ?? selected.name.replace(/\.[^.]+$/, ""));
    if (replacing) setCategory(replacing.category);
  };

  const submit = async () => {
    if (!file || !title.trim() || uploadLock.current) return;
    uploadLock.current = true;
    setUploading(true);
    try {
      const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
      const contentType = mimeByExtension[extension];
      const signed = await requestUpload.mutateAsync({
        companyId,
        data: { fileName: file.name, contentType, size: file.size },
      });
      const putResult = await fetch(signed.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": contentType },
        body: file,
      });
      if (!putResult.ok) throw new Error("Não foi possível enviar o arquivo. Tente novamente.");
      await createDocument.mutateAsync({
        companyId,
        data: {
          title: title.trim(),
          category,
          referencePeriod: referencePeriod || null,
          description: description.trim() || null,
          fileName: file.name,
          contentType,
          size: file.size,
          objectPath: signed.objectPath,
          ...(replacing ? { previousVersionId: replacing.id } : {}),
        },
      });
      await queryClient.invalidateQueries({ queryKey: getListCompanyDocumentsQueryKey(companyId) });
      toast({ title: replacing ? "Nova versão enviada" : "Documento enviado", description: "O arquivo já está disponível para conferência." });
      reset(); onOpenChange(false); onUploaded();
    } catch (error) {
      toast({ title: "Envio não concluído", description: error instanceof Error ? error.message : "Confira sua conexão e tente novamente.", variant: "destructive" });
    } finally {
      uploadLock.current = false;
      setUploading(false);
    }
  };

  return <Dialog open={open} onOpenChange={(next) => { if (busy) return; if (!next) reset(); onOpenChange(next); }}>
    <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl" data-testid="dialog-document-upload">
      <DialogHeader>
        <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-50 text-teal-800"><UploadCloud size={21} /></div>
        <DialogTitle className="font-serif text-2xl">{replacing ? "Substituir documento" : "Enviar documento"}</DialogTitle>
        <p className="text-sm text-muted-foreground">{replacing ? `Será criada a versão seguinte de “${replacing.title}”.` : "Os arquivos ficam restritos a esta empresa e ao escritório contábil."}</p>
      </DialogHeader>
      <div className="space-y-4 py-2">
        <label className="block cursor-pointer rounded-2xl border border-dashed border-teal-300 bg-teal-50/50 px-5 py-6 text-center transition-colors hover:bg-teal-50" data-testid="dropzone-upload">
          <input type="file" accept={accepted} className="sr-only" onChange={(event) => handleFile(event.currentTarget.files?.[0])} disabled={busy} data-testid="input-document-file" />
          <Paperclip size={20} className="mx-auto mb-2 text-teal-800" />
          {file ? <><p className="font-semibold text-foreground" data-testid="text-selected-file">{file.name}</p><p className="mt-1 text-xs text-muted-foreground">{formatSize(file.size)} · clique para trocar</p></>
            : <><p className="font-semibold text-foreground">Escolha um arquivo para anexar</p><p className="mt-1 text-xs text-muted-foreground">PDF, PNG, JPG, DOCX, XLSX ou CSV · até 15 MB</p></>}
        </label>
        <label className="block space-y-1.5 text-sm font-medium">Nome do documento
          <Input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} placeholder="Ex.: Extrato bancário" data-testid="input-document-title" />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1.5 text-sm font-medium">Categoria
            <select value={category} onChange={(event) => setCategory(event.target.value as Category)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" data-testid="select-document-category">
              {categoryOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="block space-y-1.5 text-sm font-medium">Mês de referência
            <Input type="month" value={referencePeriod} onChange={(event) => setReferencePeriod(event.target.value)} data-testid="input-reference-period" />
          </label>
        </div>
        <label className="block space-y-1.5 text-sm font-medium">Observação <span className="font-normal text-muted-foreground">(opcional)</span>
          <Textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={3} maxLength={1000} placeholder="Contexto útil para quem fará a conferência" data-testid="input-document-description" />
        </label>
      </div>
      <DialogFooter className="gap-2">
        <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy} data-testid="button-cancel-upload">Cancelar</Button>
        <Button onClick={submit} disabled={busy || !file || !title.trim()} className="bg-teal-800 text-white hover:bg-teal-900" data-testid="button-submit-upload">
          {busy ? <><RefreshCw size={15} className="mr-2 animate-spin" />Enviando…</> : <><UploadCloud size={15} className="mr-2" />{replacing ? "Enviar nova versão" : "Enviar documento"}</>}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}

export default function DocumentPortal({ role }: { role: PortalRole }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const companiesQuery = useListCompanies();
  const companies = (companiesQuery.data ?? []) as CompanyChoice[];
  // The API already scopes this list to the signed-in user's company access.
  const availableCompanies = companies;
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selectedCompany = availableCompanies.find((company) => company.id === selectedId) ?? availableCompanies[0];
  const companyId = selectedCompany?.id ?? 0;
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [periodFilter, setPeriodFilter] = useState("");
  const [expandedHistory, setExpandedHistory] = useState<number | null>(null);
  const [conversationDocument, setConversationDocument] = useState<number | null>(null);
  const [messageDraft, setMessageDraft] = useState("");
  const [reviewNotes, setReviewNotes] = useState<Record<number, string>>({});
  const [uploadOpen, setUploadOpen] = useState(false);
  const [replacement, setReplacement] = useState<CompanyDocument | null>(null);

  const documentsQuery = useListCompanyDocuments(companyId, undefined, {
    query: {
      queryKey: getListCompanyDocumentsQueryKey(companyId),
      refetchInterval: 15000,
    },
  });
  const messagesQuery = useListCompanyMessages(companyId, {
    query: { queryKey: getListCompanyMessagesQueryKey(companyId), refetchInterval: 10000 },
  });
  const sendMessage = useCreateCompanyMessage();
  const reviewDocument = useReviewCompanyDocument();
  const allDocuments = (documentsQuery.data ?? []) as DocumentWithNames[];

  const latestDocuments = useMemo(() => {
    const supersededIds = new Set(allDocuments.map((document) => document.previousVersionId).filter((id): id is number => !!id));
    return allDocuments.filter((document) => !supersededIds.has(document.id))
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [allDocuments]);
  const visibleDocuments = useMemo(() => latestDocuments.filter((document) => {
    const matchesSearch = !search || `${document.title} ${document.fileName} ${document.uploadedByName ?? ""}`.toLowerCase().includes(search.toLowerCase());
    return matchesSearch
      && (categoryFilter === "all" || document.category === categoryFilter)
      && (statusFilter === "all" || document.status === statusFilter)
      && (!periodFilter || document.referencePeriod === periodFilter);
  }), [latestDocuments, search, categoryFilter, statusFilter, periodFilter]);
  const counts = useMemo(() => ({
    pending: latestDocuments.filter((document) => document.status === "pending_review").length,
    approved: latestDocuments.filter((document) => document.status === "approved").length,
    changes: latestDocuments.filter((document) => document.status === "needs_changes").length,
  }), [latestDocuments]);
  const messages = ((messagesQuery.data ?? []) as { id: number; documentId?: number | null; senderId: number; senderName: string; senderRole: string; body: string; createdAt: string }[])
    .filter((message) => (message.documentId ?? null) === conversationDocument)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  const conversationTitle = conversationDocument === null
    ? "Conversa da empresa"
    : allDocuments.find((document) => document.id === conversationDocument)?.title ?? "Conversa do documento";

  const submitMessage = async () => {
    const body = messageDraft.trim();
    if (!body || !companyId || sendMessage.isPending) return;
    try {
      await sendMessage.mutateAsync({ companyId, data: { documentId: conversationDocument, body } });
      setMessageDraft("");
      await queryClient.invalidateQueries({ queryKey: getListCompanyMessagesQueryKey(companyId) });
    } catch (error) {
      toast({ title: "Mensagem não enviada", description: error instanceof Error ? error.message : "Tente novamente.", variant: "destructive" });
    }
  };
  const review = async (document: CompanyDocument, status: "approved" | "needs_changes") => {
    const note = reviewNotes[document.id]?.trim() ?? "";
    if (status === "needs_changes" && !note) {
      toast({ title: "Inclua uma orientação", description: "Explique o que precisa ser ajustado antes de solicitar alterações.", variant: "destructive" });
      return;
    }
    try {
      await reviewDocument.mutateAsync({
        companyId, documentId: document.id,
        data: { status, reviewNote: note || null },
      });
      await queryClient.invalidateQueries({ queryKey: getListCompanyDocumentsQueryKey(companyId) });
      toast({ title: status === "approved" ? "Documento aprovado" : "Ajustes solicitados" });
    } catch (error) {
      toast({ title: "Revisão não registrada", description: error instanceof Error ? error.message : "Tente novamente.", variant: "destructive" });
    }
  };
  const download = async (document: CompanyDocument) => {
    try {
      // CSV downloads must remain bytes; automatic MIME detection returns text.
      const options: RequestInit & { responseType: "blob" } = { responseType: "blob" };
      const blob = await downloadCompanyDocument(companyId, document.id, options);
      const url = URL.createObjectURL(blob);
      const anchor = window.document.createElement("a");
      anchor.href = url; anchor.download = document.fileName; anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      toast({ title: "Download indisponível", description: error instanceof Error ? error.message : "Não foi possível baixar este arquivo.", variant: "destructive" });
    }
  };
  const exportDocumentsPdf = () => {
    const opened = exportPdf({
      title: "Relatório de documentos",
      subtitle: `Empresa: ${selectedCompany?.name ?? "—"} · lista conforme filtros selecionados.`,
      referenceDate: new Intl.DateTimeFormat("pt-BR").format(new Date()),
      columns: ["Documento", "Categoria", "Competência", "Status", "Arquivo", "Enviado por", "Data de envio"],
      rows: visibleDocuments.map((document) => [
        document.title,
        categoryLabels[document.category],
        document.referencePeriod ?? "—",
        statusLabels[document.status] ?? document.status,
        document.fileName,
        document.uploadedByName ?? "Participante",
        formatDateTime(document.createdAt),
      ]),
    });
    if (!opened) toast({ title: "Não foi possível abrir a impressão", description: "Permita janelas pop-up para salvar o relatório em PDF.", variant: "destructive" });
  };

  return <AppLayout>
    <div className="min-h-full bg-[#f3f7f5] pb-10" data-testid={`page-documents-${role}`}>
      <header className="border-b border-[#dce8e4] bg-[#f9fbf9]">
        <div className="mx-auto max-w-[1480px] px-4 py-7 sm:px-7 lg:px-9">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div>
              <div className="mb-3 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-teal-800">
                <LockKeyhole size={14} /> Espaço privado · documentos
              </div>
              <h1 className="font-serif text-3xl font-extrabold tracking-[-0.04em] text-[#18342f] sm:text-[38px]" data-testid="text-page-title">
                Arquivos em ordem.<br className="sm:hidden" /> Revisões à vista.
              </h1>
              <p className="mt-2 max-w-xl text-sm text-[#5b716c]">Envios, aprovações e conversas da empresa em um só lugar, com histórico de cada versão.</p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              {selectedCompany && <Button variant="outline" onClick={exportDocumentsPdf} disabled={!visibleDocuments.length} className="h-11 rounded-xl" data-testid="button-export-documents-pdf">
                <Download size={16} className="mr-2" /> Exportar PDF
              </Button>}
              {role === "accountant" && <label className="min-w-[230px]">
                <span className="sr-only">Selecionar empresa</span>
                <select value={selectedCompany?.id ?? ""} onChange={(event) => {
                  setSelectedId(Number(event.target.value));
                  setConversationDocument(null);
                  setExpandedHistory(null);
                  setMessageDraft("");
                  setReviewNotes({});
                  setReplacement(null);
                  setUploadOpen(false);
                }} className="h-11 w-full rounded-xl border border-[#d7e5e0] bg-white px-3.5 text-sm font-semibold text-[#254640] outline-none focus:ring-2 focus:ring-teal-700/20" data-testid="select-company">
                  {availableCompanies.map((company) => <option value={company.id} key={company.id}>{company.name}</option>)}
                </select>
              </label>}
              {selectedCompany && <Button onClick={() => { setReplacement(null); setUploadOpen(true); }} className="h-11 rounded-xl bg-[#1c5d51] px-4 font-semibold text-white shadow-sm hover:bg-[#174a41]" data-testid="button-new-document">
                <FilePlus2 size={17} className="mr-2" /> Novo documento
              </Button>}
            </div>
          </div>
          {selectedCompany && <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[#e5eeea] pt-4 text-xs text-[#5b716c]">
            <span className="inline-flex items-center gap-2 font-semibold text-[#294a43]" data-testid="text-selected-company"><Building2 size={14} />{selectedCompany.name}</span>
            <span className="h-1 w-1 rounded-full bg-[#a7bab4]" />
            <span className="inline-flex items-center gap-1.5"><ShieldCheck size={13} />Acesso restrito aos participantes</span>
            {role === "accountant" && <span className="ml-auto hidden text-[11px] md:inline">Carteira do escritório</span>}
          </div>}
        </div>
      </header>

      <main className="mx-auto max-w-[1480px] px-4 pt-6 sm:px-7 lg:px-9">
        {companiesQuery.isLoading ? <div className="grid gap-4 md:grid-cols-3"><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /></div>
        : companiesQuery.isError ? <Card className="border-rose-200"><CardContent className="flex items-center justify-between gap-4 p-5"><p className="text-sm text-rose-800">Não foi possível carregar as empresas acessíveis.</p><Button variant="outline" onClick={() => companiesQuery.refetch()} data-testid="button-retry-companies">Tentar novamente</Button></CardContent></Card>
        : !selectedCompany ? <Card className="border-[#dce8e4]"><CardContent className="py-14 text-center"><Building2 className="mx-auto mb-3 text-[#8da49d]" size={30} /><p className="font-semibold text-[#294a43]" data-testid="text-no-company">Nenhuma empresa vinculada a este acesso.</p><p className="mt-1 text-sm text-muted-foreground">Peça ao escritório para conferir o vínculo da empresa.</p></CardContent></Card>
        : <>
          <section className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3" aria-label="Resumo de revisão">
            {[
              { label: "Aguardando revisão", value: counts.pending, icon: FileClock, tone: "amber" },
              { label: "Aprovados", value: counts.approved, icon: FileCheck2, tone: "green" },
              { label: "Precisam de ajustes", value: counts.changes, icon: TriangleAlert, tone: "rose" },
            ].map((item) => <Card key={item.label} className="overflow-hidden rounded-2xl border-[#dce8e4] bg-white shadow-[0_2px_12px_rgba(27,65,55,.035)]" data-testid={`card-summary-${item.tone}`}>
              <CardContent className="flex items-center gap-4 p-4">
                <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${item.tone === "amber" ? "bg-amber-50 text-amber-800" : item.tone === "green" ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}><item.icon size={19} /></div>
                <div><p className="text-[11px] font-semibold uppercase tracking-[.1em] text-[#70837d]">{item.label}</p><p className="mt-0.5 font-serif text-2xl font-bold text-[#203b35]" data-testid={`value-summary-${item.tone}`}>{item.value}</p></div>
              </CardContent>
            </Card>)}
          </section>

          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_370px]">
            <section className="min-w-0 overflow-hidden rounded-2xl border border-[#dce8e4] bg-white shadow-[0_4px_20px_rgba(27,65,55,.045)]">
              <div className="flex flex-col gap-3 border-b border-[#e8efec] px-4 py-4 sm:px-5">
                <div className="flex items-center justify-between gap-3">
                  <div><h2 className="font-serif text-xl font-bold text-[#203b35]">Documentos</h2><p className="mt-0.5 text-xs text-[#71847e]">{visibleDocuments.length} {visibleDocuments.length === 1 ? "arquivo" : "arquivos"} nesta visualização</p></div>
                  <div className="hidden items-center gap-1.5 rounded-full bg-[#eff6f3] px-3 py-1.5 text-[11px] font-semibold text-[#456b60] sm:flex"><FolderOpen size={13} />Mais recentes primeiro</div>
                </div>
                <div className="grid gap-2 sm:grid-cols-[minmax(160px,1fr)_repeat(3,minmax(125px,155px))]">
                  <div className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#839790]" /><Input className="h-10 rounded-xl border-[#dce8e4] pl-9 text-sm" placeholder="Buscar documento..." value={search} onChange={(event) => setSearch(event.target.value)} data-testid="input-search-documents" /></div>
                  <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="h-10 rounded-xl border border-[#dce8e4] bg-white px-3 text-sm text-[#45615b] outline-none focus:ring-2 focus:ring-teal-700/20" data-testid="filter-document-category">
                    <option value="all">Todas as categorias</option>{categoryOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                  <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="h-10 rounded-xl border border-[#dce8e4] bg-white px-3 text-sm text-[#45615b] outline-none focus:ring-2 focus:ring-teal-700/20" data-testid="filter-document-status">
                    <option value="all">Todos os estados</option>{statusOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                  <Input aria-label="Filtrar por mês de referência" type="month" value={periodFilter} onChange={(event) => setPeriodFilter(event.target.value)} className="h-10 rounded-xl border-[#dce8e4] text-sm" data-testid="filter-reference-period" />
                </div>
              </div>
              {documentsQuery.isLoading ? <div className="space-y-3 p-5">{[1, 2, 3].map((item) => <Skeleton key={item} className="h-28 rounded-xl" />)}</div>
              : documentsQuery.isError ? <div className="p-10 text-center"><TriangleAlert size={24} className="mx-auto mb-2 text-rose-600" /><p className="text-sm text-[#5b716c]">A lista de documentos não carregou.</p><Button variant="outline" size="sm" className="mt-3" onClick={() => documentsQuery.refetch()} data-testid="button-retry-documents">Tentar novamente</Button></div>
              : visibleDocuments.length === 0 ? <div className="px-5 py-14 text-center" data-testid="empty-documents">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eff6f3] text-[#52796d]"><FileArchive size={22} /></div>
                <p className="font-semibold text-[#294a43]">{latestDocuments.length ? "Nenhum documento corresponde aos filtros." : "A pasta está pronta para receber arquivos."}</p>
                <p className="mx-auto mt-1 max-w-sm text-sm text-[#73857f]">{latestDocuments.length ? "Tente remover um filtro ou buscar por outro termo." : "Envie o primeiro documento para iniciar a revisão contábil."}</p>
                {!latestDocuments.length && <Button onClick={() => setUploadOpen(true)} className="mt-4 rounded-xl bg-[#1c5d51] text-white hover:bg-[#174a41]" data-testid="button-empty-upload"><UploadCloud size={15} className="mr-2" />Enviar primeiro documento</Button>}
              </div>
              : <div className="divide-y divide-[#edf2ef]">
                {visibleDocuments.map((document) => {
                  const chain = [document];
                  let cursor = document;
                  while (cursor.previousVersionId) {
                    const prior = allDocuments.find((item) => item.id === cursor.previousVersionId);
                    if (!prior || chain.some((item) => item.id === prior.id)) break;
                    chain.push(prior); cursor = prior;
                  }
                  const historyOpen = expandedHistory === document.id;
                  const isPending = document.status === "pending_review";
                  return <article key={document.id} className="px-4 py-4 transition-colors hover:bg-[#fbfdfc] sm:px-5" data-testid={`row-document-${document.id}`}>
                    <div className="flex gap-3">
                      <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#edf5f1] text-[#3b6f61]"><FileText size={18} /></div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="max-w-full truncate font-semibold text-[#233e38]" data-testid={`text-document-title-${document.id}`}>{document.title}</h3>
                          <span className="rounded-md bg-[#edf4f1] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#54766b]">v{document.version} · atual</span>
                          <DocumentState status={document.status} />
                        </div>
                        <p className="mt-1 truncate text-xs text-[#647a73]">{document.fileName}</p>
                        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-[#768981]">
                          <span className="inline-flex items-center gap-1"><FolderOpen size={12} />{categoryLabels[document.category]}</span>
                          {document.referencePeriod && <span className="inline-flex items-center gap-1"><CalendarDays size={12} />{document.referencePeriod}</span>}
                          <span>{formatSize(document.size)}</span>
                          <span>Enviado por <strong className="font-semibold text-[#506a62]">{document.uploadedByName ?? "Participante"}</strong> · {formatDateTime(document.createdAt)}</span>
                        </div>
                        {document.description && <p className="mt-2 text-xs leading-relaxed text-[#6a7f78]">{document.description}</p>}
                        {document.reviewedAt && <div className={`mt-3 rounded-xl border px-3 py-2 text-xs ${document.status === "needs_changes" ? "border-rose-100 bg-rose-50/70 text-rose-900" : "border-emerald-100 bg-emerald-50/70 text-emerald-900"}`} data-testid={`text-review-note-${document.id}`}>
                          <p className="font-bold">{document.status === "needs_changes" ? "Orientação para ajuste" : "Nota da revisão"}</p>
                          <p className="mt-0.5">{document.reviewNote}</p>
                          {document.reviewedByName && <p className="mt-1 text-[10px] opacity-75">{document.reviewedByName} · {formatDateTime(document.reviewedAt)}</p>}
                        </div>}
                        {role === "accountant" && isPending && <div className="mt-3 rounded-xl border border-[#e4ece8] bg-[#f8fbf9] p-3" data-testid={`review-controls-${document.id}`}>
                          <Textarea rows={2} maxLength={1000} placeholder="Nota para a empresa (obrigatória ao solicitar ajustes)" value={reviewNotes[document.id] ?? ""} onChange={(event) => setReviewNotes((prev) => ({ ...prev, [document.id]: event.target.value }))} className="resize-none border-[#dce8e4] bg-white text-xs" data-testid={`input-review-note-${document.id}`} />
                          <div className="mt-2 flex flex-wrap justify-end gap-2">
                            <Button variant="outline" size="sm" onClick={() => review(document, "needs_changes")} disabled={reviewDocument.isPending} className="h-8 rounded-lg border-rose-200 text-rose-800 hover:bg-rose-50" data-testid={`button-request-changes-${document.id}`}><X size={14} className="mr-1.5" />Solicitar ajustes</Button>
                            <Button size="sm" onClick={() => review(document, "approved")} disabled={reviewDocument.isPending} className="h-8 rounded-lg bg-[#1c5d51] text-white hover:bg-[#174a41]" data-testid={`button-approve-document-${document.id}`}><Check size={14} className="mr-1.5" />Aprovar</Button>
                          </div>
                        </div>}
                        <div className="mt-3 flex flex-wrap items-center gap-1.5">
                          <Button variant="ghost" size="sm" onClick={() => download(document)} className="h-8 rounded-lg px-2.5 text-xs text-[#476a60] hover:bg-[#edf5f1]" data-testid={`button-download-${document.id}`}><Download size={14} className="mr-1.5" />Baixar</Button>
                          <Button variant="ghost" size="sm" onClick={() => { setReplacement(document); setUploadOpen(true); }} className="h-8 rounded-lg px-2.5 text-xs text-[#476a60] hover:bg-[#edf5f1]" data-testid={`button-replace-${document.id}`}><RefreshCw size={13} className="mr-1.5" />Substituir</Button>
                          <Button variant="ghost" size="sm" onClick={() => setConversationDocument(document.id)} className="h-8 rounded-lg px-2.5 text-xs text-[#476a60] hover:bg-[#edf5f1]" data-testid={`button-document-chat-${document.id}`}><MessageCircle size={14} className="mr-1.5" />Conversa</Button>
                          {chain.length > 1 && <Button variant="ghost" size="sm" onClick={() => setExpandedHistory(historyOpen ? null : document.id)} className="h-8 rounded-lg px-2.5 text-xs text-[#6c8079] hover:bg-[#edf5f1]" data-testid={`button-history-${document.id}`}>
                            {historyOpen ? <ChevronDown size={14} className="mr-1.5" /> : <ChevronRight size={14} className="mr-1.5" />}
                            {chain.length - 1} {chain.length - 1 === 1 ? "versão anterior" : "versões anteriores"}
                          </Button>}
                        </div>
                        {historyOpen && chain.slice(1).map((version) => <div key={version.id} className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e7efeb] bg-[#f8fbf9] px-3 py-2.5 text-xs" data-testid={`row-version-${version.id}`}>
                          <div className="min-w-0"><p className="font-semibold text-[#38574e]">Versão {version.version} <span className="font-normal text-[#80918b]">· {version.fileName}</span></p><p className="mt-0.5 text-[#7a8d86]">Enviada por {version.uploadedByName ?? "Participante"} · {formatDateTime(version.createdAt)}</p>{version.reviewedAt && <p className="mt-1 text-[#506a62]">{version.reviewNote || "Revisão registrada"} · {version.reviewedByName ?? "Contador"} · {formatDateTime(version.reviewedAt)}</p>}<Button variant="ghost" size="sm" onClick={() => setConversationDocument(version.id)} data-testid={`button-version-chat-${version.id}`}>Conversa desta versão</Button></div>
                          <div className="flex items-center gap-2"><DocumentState status={version.status} /><Button variant="outline" size="sm" className="h-7 rounded-lg px-2 text-[11px]" onClick={() => download(version)} data-testid={`button-download-version-${version.id}`}><Download size={12} className="mr-1" />Baixar</Button></div>
                        </div>)}
                      </div>
                    </div>
                  </article>;
                })}
              </div>}
            </section>

            <aside className="overflow-hidden rounded-2xl border border-[#dce8e4] bg-white shadow-[0_4px_20px_rgba(27,65,55,.045)] xl:sticky xl:top-4" data-testid="panel-conversation">
              <div className="border-b border-[#e8efec] bg-[#f8fbf9] px-4 pt-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e9f3ef] text-[#2d6659]"><MessageSquareText size={18} /></div>
                  <div className="min-w-0"><h2 className="font-serif text-lg font-bold text-[#203b35]">Conversas</h2><p className="truncate text-[11px] text-[#748780]" data-testid="text-conversation-title">{conversationTitle}</p></div>
                </div>
                <div className="mt-4 flex gap-2 overflow-x-auto pb-3">
                  <button onClick={() => setConversationDocument(null)} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${conversationDocument === null ? "bg-[#1c5d51] text-white" : "bg-white text-[#5d776e] ring-1 ring-[#dce8e4] hover:bg-[#edf5f1]"}`} data-testid="tab-company-chat">Empresa</button>
                  {conversationDocument !== null && <button type="button" aria-current="page" disabled className="shrink-0 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[#5d776e] ring-1 ring-[#dce8e4] disabled:cursor-default" data-testid="tab-document-chat">
                    {allDocuments.find((document) => document.id === conversationDocument)?.title ?? "Documento"}
                  </button>}
                </div>
              </div>
              <div className="flex h-[360px] flex-col xl:h-[490px]">
                {messagesQuery.isLoading ? <div className="space-y-3 p-4"><Skeleton className="h-16 w-4/5 rounded-xl" /><Skeleton className="ml-auto h-14 w-3/4 rounded-xl" /><Skeleton className="h-16 w-2/3 rounded-xl" /></div>
                : messagesQuery.isError ? <div className="m-auto px-5 text-center"><p className="text-sm text-[#697f77]">Não foi possível carregar as mensagens.</p><Button variant="outline" size="sm" className="mt-3" onClick={() => messagesQuery.refetch()} data-testid="button-retry-messages">Tentar novamente</Button></div>
                : messages.length === 0 ? <div className="m-auto max-w-[250px] px-5 text-center" data-testid="empty-messages"><div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#eff6f3] text-[#648477]"><MessageCircle size={18} /></div><p className="text-sm font-semibold text-[#3e5a51]">Conversa iniciada por você</p><p className="mt-1 text-xs leading-relaxed text-[#81918b]">Use este espaço para alinhar documentos e pendências com a outra parte.</p></div>
                : <div className="flex-1 space-y-3 overflow-y-auto px-3 py-4" data-testid="list-messages">
                  {messages.map((message) => {
                    const own = message.senderId === user?.id;
                    return <div key={message.id} className={`flex ${own ? "justify-end" : "justify-start"}`} data-testid={`message-${message.id}`}>
                      <div className={`max-w-[88%] rounded-2xl px-3 py-2.5 ${own ? "rounded-br-md bg-[#1c5d51] text-white" : "rounded-bl-md bg-[#f0f5f2] text-[#34534a]"}`}>
                        <p className={`mb-1 text-[10px] font-bold ${own ? "text-teal-100" : "text-[#607a70]"}`}>{message.senderName} <span className="font-medium opacity-75">· {message.senderRole === "accountant" ? "Contador" : message.senderRole === "client" ? "Empresa" : "Gestor"}</span></p>
                        <p className="whitespace-pre-wrap break-words text-xs leading-relaxed">{message.body}</p>
                        <p className={`mt-1.5 text-right text-[9px] ${own ? "text-teal-100/80" : "text-[#879891]"}`}>{formatDateTime(message.createdAt)}</p>
                      </div>
                    </div>;
                  })}
                </div>}
                <div className="border-t border-[#e8efec] p-3">
                  <div className="flex items-end gap-2">
                    <Textarea value={messageDraft} onChange={(event) => setMessageDraft(event.target.value)} maxLength={4000} rows={2} placeholder="Escreva uma mensagem…" className="min-h-[42px] resize-none rounded-xl border-[#dce8e4] text-xs" data-testid="input-message" onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void submitMessage(); } }} />
                    <Button size="icon" onClick={submitMessage} disabled={!messageDraft.trim() || sendMessage.isPending} className="h-10 w-10 shrink-0 rounded-xl bg-[#1c5d51] text-white hover:bg-[#174a41]" aria-label="Enviar mensagem" data-testid="button-send-message"><Send size={16} /></Button>
                  </div>
                  <p className="mt-1.5 text-right text-[10px] text-[#94a29d]">Enter para enviar · Shift + Enter para nova linha</p>
                </div>
              </div>
            </aside>
          </div>
          <div className="mt-5 flex items-start gap-2 rounded-xl border border-[#dce8e4] bg-[#edf5f1] px-4 py-3 text-xs text-[#557268]" data-testid="notice-confidentiality">
            <ShieldCheck size={15} className="mt-0.5 shrink-0" /><p><strong className="font-semibold">Trilha de revisão ativa.</strong> Cada envio, aprovação e pedido de ajuste mantém autor, data e versão registrados.</p>
          </div>
        </>}
      </main>
      {companyId > 0 && <UploadDialog open={uploadOpen} onOpenChange={(open) => { setUploadOpen(open); if (!open) setReplacement(null); }} companyId={companyId} replacing={replacement} onUploaded={() => { setReplacement(null); }} />}
    </div>
  </AppLayout>;
}
