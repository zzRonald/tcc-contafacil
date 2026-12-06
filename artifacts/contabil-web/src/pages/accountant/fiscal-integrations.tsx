import { Link, useParams } from "wouter";
import { getGetFiscalIntegrationStatusQueryKey, useGetFiscalIntegrationStatus, useListCompanies } from "@workspace/api-client-react";
import AppLayout from "@/components/AppLayout";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  FileText,
  ShieldCheck,
  Users,
} from "lucide-react";

export default function AccountantFiscalIntegrations() {
  const params = useParams<{ id: string }>();
  const companyId = Number(params.id);
  const { data: companies } = useListCompanies();
  const company = (companies ?? []).find((item) => item.id === companyId);
  const { data: status, isLoading, isError } = useGetFiscalIntegrationStatus(companyId, {
    query: {
      queryKey: getGetFiscalIntegrationStatusQueryKey(companyId),
      enabled: Number.isSafeInteger(companyId) && companyId > 0,
    },
  });

  return (
    <AppLayout>
      <div className="space-y-5 p-6" data-testid="accountant-fiscal-integrations">
        <div>
          <Link href="/accountant/companies">
            <span className="mb-1.5 flex w-fit cursor-pointer items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
              <ArrowLeft size={14} /> Empresas
            </span>
          </Link>
          <h1 className="text-2xl font-bold text-foreground">Integrações fiscais</h1>
          <p className="mt-1 text-sm text-muted-foreground">{company?.name ?? `Empresa #${companyId}`}</p>
        </div>

        <Alert className="border-amber-300 bg-amber-50 text-amber-950">
          <AlertTriangle size={16} />
          <AlertDescription>
            Nenhuma transmissão fiscal está habilitada. Esta tela informa os requisitos e prepara dados; não envia eventos ao eSocial nem emite NFS-e.
          </AlertDescription>
        </Alert>

        {isLoading ? (
          <div className="grid gap-4 lg:grid-cols-2">
            <Skeleton className="h-72 rounded-xl" />
            <Skeleton className="h-72 rounded-xl" />
          </div>
        ) : isError || !status ? (
          <Alert variant="destructive">
            <AlertDescription>Não foi possível carregar o estado das integrações. Verifique o acesso a esta empresa e tente novamente.</AlertDescription>
          </Alert>
        ) : (
          <>
            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Users size={18} className="text-primary" /> eSocial
                    </CardTitle>
                    <p className="mt-1 text-sm text-muted-foreground">Preparação de dados de empregados</p>
                  </div>
                  <Badge variant="outline" className="border-amber-300 text-amber-800">Preparação somente</Badge>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-sm text-muted-foreground">
                    Importe um CSV autorizado para o cadastro e revise os funcionários. A importação não cria nem transmite eventos oficiais.
                  </p>
                  <div className="rounded-md border bg-muted/30 p-3">
                    <p className="mb-2 text-sm font-medium">Requisitos para transmissão externa</p>
                    <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                      {status.esocial.requirements.map((requirement) => <li key={requirement}>{requirement}</li>)}
                    </ul>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild size="sm">
                      <Link href={`/accountant/companies/${companyId}/employees`}>
                        <FileText size={14} className="mr-2" /> Abrir funcionários
                      </Link>
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <a href={status.esocial.documentationUrl} target="_blank" rel="noreferrer">
                        Manual oficial <ExternalLink size={13} className="ml-2" />
                      </a>
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <FileText size={18} className="text-primary" /> NFS-e
                    </CardTitle>
                    <p className="mt-1 text-sm text-muted-foreground">Compatibilidade municipal e ambientes oficiais</p>
                  </div>
                  <Badge variant="outline" className="border-gray-300 text-gray-700">Não configurada</Badge>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <ShieldCheck size={16} className="text-amber-600" />
                    Ambiente: {status.nfse.environment === "not_configured" ? "não configurado" : status.nfse.environment}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    A operação online só poderá ser habilitada quando o município e o serviço forem compatíveis com o padrão oficial, houver autorização e os testes de homologação forem concluídos.
                  </p>
                  <div className="rounded-md border bg-muted/30 p-3">
                    <p className="mb-2 text-sm font-medium">Antes de habilitar</p>
                    <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                      {status.nfse.requirements.map((requirement) => <li key={requirement}>{requirement}</li>)}
                    </ul>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild size="sm" variant="outline">
                      <a href={status.nfse.homologationDocumentationUrl} target="_blank" rel="noreferrer">
                        Documentação de homologação <ExternalLink size={13} className="ml-2" />
                      </a>
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <a href={status.nfse.documentationUrl} target="_blank" rel="noreferrer">
                        Documentação de produção <ExternalLink size={13} className="ml-2" />
                      </a>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <CheckCircle2 size={13} /> Estado consultado em {new Date(status.checkedAt).toLocaleString("pt-BR")}
            </p>
          </>
        )}
      </div>
    </AppLayout>
  );
}
