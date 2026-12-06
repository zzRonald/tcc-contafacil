export const ESOCIAL_DOCUMENTATION_URL =
  "https://www.gov.br/esocial/pt-br/documentacao-tecnica/manuais/mos-s-1-3-consolidada-ate-a-no-s-1-3-12-2026.pdf";
export const NFSE_PRODUCTION_DOCUMENTATION_URL =
  "https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual";
export const NFSE_HOMOLOGATION_DOCUMENTATION_URL =
  "https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-em-homologacao";

export function getFiscalIntegrationStatus(companyId: number, now = new Date()) {
  return {
    companyId,
    esocial: {
      state: "preparation_only" as const,
      onlineTransmissionEnabled: false,
      requirements: [
        "Certificado digital ICP-Brasil e assinatura dos eventos.",
        "Procuração eletrônica ou autorização válida para atuar pela empresa.",
        "Ambiente habilitado e validação dos eventos na versão vigente do eSocial.",
      ],
      documentationUrl: ESOCIAL_DOCUMENTATION_URL,
    },
    nfse: {
      state: "not_configured" as const,
      environment: "not_configured" as const,
      onlineTransmissionEnabled: false,
      requirements: [
        "Confirmar adesão do município e compatibilidade do serviço com o padrão nacional.",
        "Configurar credenciais e autorização do responsável em armazenamento seguro.",
        "Validar a operação primeiro no ambiente de homologação documentado.",
      ],
      documentationUrl: NFSE_PRODUCTION_DOCUMENTATION_URL,
      homologationDocumentationUrl: NFSE_HOMOLOGATION_DOCUMENTATION_URL,
    },
    checkedAt: now.toISOString(),
  };
}
