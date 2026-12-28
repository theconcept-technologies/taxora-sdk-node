// Client
export { TaxoraClient } from './client/TaxoraClient.js';
export { TaxoraClientFactory } from './client/TaxoraClientFactory.js';
export type { TaxoraClientOptions } from './client/TaxoraClient.js';

// Endpoints
export { AuthEndpoint } from './endpoints/AuthEndpoint.js';
export { CompanyEndpoint } from './endpoints/CompanyEndpoint.js';
export { VatEndpoint } from './endpoints/VatEndpoint.js';
export type { VatRegisterFactsOptions } from './endpoints/VatEndpoint.js';
export { SmartEnrichmentEndpoint } from './endpoints/SmartEnrichmentEndpoint.js';
export type {
  SmartEnrichmentInput,
  SmartEnrichmentUsage,
  SmartEnrichmentUsageHistoryEntry,
  SmartEnrichmentExportOptions,
  SmartEnrichmentStatisticsOptions,
  SmartEnrichmentWaitOptions,
} from './endpoints/SmartEnrichmentEndpoint.js';
export {
  EReportingEndpoint,
  PEPPOL_PARTICIPANT_SCHEMES,
  COMPLIANCE_VAT_REGIMES,
  COMPLIANCE_PAYMENT_MEANS,
  PaymentMeans,
} from './endpoints/EReportingEndpoint.js';
export type {
  RevenueStatisticsFilters,
  EReportingInterval,
  ComplianceEnterpriseSize,
  ComplianceTypeOperation,
  ComplianceVatRegime,
  ComplianceInvoicePaymentMeans,
  CompliancePaymentServiceName,
  ComplianceTransactionRequestType,
  ComplianceTransactionRequestState,
  ComplianceTaxReportRequestState,
  ComplianceRequestService,
  CreateComplianceEnrollmentInput,
  CreateNorwayEnrollmentInput,
  NorwayEnrollmentInput,
  CreateGermanyEnrollmentInput,
  GermanyEnrollmentInput,
  CreatePeppolEnrollmentInput,
  AnyComplianceEnrollmentInput,
  PeppolEInvoicingCountry,
  ComplianceEInvoiceFormat,
  ComplianceInvoiceDelivery,
  ComplianceTransactionBuyerInput,
  CreateComplianceTransactionInput,
  UpdateComplianceTransactionInput,
  CreateCreditNoteInput,
  ComplianceInvoiceLineInput,
  ComplianceInvoiceTaxInput,
  ComplianceLineDiscountInput,
  ComplianceInvoiceDiscountInput,
  ComplianceTransactionFilters,
  ComplianceTransactionExportFilters,
  EReportingAccessRequestInput,
  RevenueTaxRatesCsvFilters,
  ComplianceTransactionDocument,
  ComplianceCheckoutSession,
  ComplianceCheckoutConfirmation,
  ComplianceNotificationDigest,
  ComplianceNotificationSettings,
  UpdateComplianceNotificationSettingsInput,
  UpdateComplianceEnrollmentSettingsInput,
  ComplianceInvoiceContactInput,
  ComplianceInvoicePdfInput,
  ComplianceInvoicePdfFields,
} from './endpoints/EReportingEndpoint.js';
export { BillingEndpoint } from './endpoints/BillingEndpoint.js';

// DTOs
export { Token } from './dto/Token.js';
export { ScoreBreakdown } from './dto/ScoreBreakdown.js';
export { CompanyAddress } from './dto/CompanyAddress.js';
export type { CompanyResource } from './dto/CompanyResource.js';
export { VatValidationAddressInput } from './dto/VatValidationAddressInput.js';
export { ProviderDocumentLine } from './dto/ProviderDocumentLine.js';
export { ProviderDocument } from './dto/ProviderDocument.js';
export { VatResource } from './dto/VatResource.js';
export { VatCollection } from './dto/VatCollection.js';
export { VatCertificateExport } from './dto/VatCertificateExport.js';
export { LocalTaxNumberRow, parseLocalTaxNumbersCsv } from './dto/LocalTaxNumberReport.js';
export type { LocalTaxNumberSummary, LocalTaxNumberReportOptions } from './dto/LocalTaxNumberReport.js';
export { SmartEnrichmentResource } from './dto/SmartEnrichmentResource.js';
export type {
  SmartEnrichmentProviderVerdict,
  SmartEnrichmentAddressQuality,
  SmartEnrichmentRejectedCandidate,
  SmartEnrichmentOfficialAddress,
  SmartEnrichmentTaxNumberSource,
} from './dto/SmartEnrichmentResource.js';
export {
  toRegisterFacts,
  toRegisterNote,
  toRegisterPublication,
  toRegisterPublications,
  registerNoteText,
} from './dto/RegisterFacts.js';
export type {
  RegisterFacts,
  RegisterNote,
  RegisterNoteParams,
  RegisterPublication,
  RegisterProceeding,
  RegisterSource,
  RegisterSeverity,
} from './dto/RegisterFacts.js';
export { VatRegisterFacts } from './dto/VatRegisterFacts.js';
export { SmartEnrichmentJob } from './dto/SmartEnrichmentJob.js';
export { SmartEnrichmentRecheck, SmartEnrichmentRecheckState } from './dto/SmartEnrichmentRecheck.js';
export type {
  SmartEnrichmentRecheckOptions,
  SmartEnrichmentRecheckRun,
  SmartEnrichmentRecheckRunState,
  SmartEnrichmentRecheckSkipReason,
} from './dto/SmartEnrichmentRecheck.js';
export { SmartEnrichmentHistoryRow } from './dto/SmartEnrichmentHistoryRow.js';
export type { SmartEnrichmentHistoryInput } from './dto/SmartEnrichmentHistoryRow.js';
export { SmartEnrichmentHistoryPage } from './dto/SmartEnrichmentHistoryPage.js';
export type { SmartEnrichmentHistoryStats } from './dto/SmartEnrichmentHistoryPage.js';
export { SmartEnrichmentStatistics } from './dto/SmartEnrichmentStatistics.js';
export type {
  SmartEnrichmentStatisticsInterval,
  SmartEnrichmentStatisticsRange,
  SmartEnrichmentStatisticsTotals,
  SmartEnrichmentTimeBucket,
  SmartEnrichmentSourceBreakdown,
  SmartEnrichmentOutcomeBreakdown,
  SmartEnrichmentConfidenceBucket,
} from './dto/SmartEnrichmentStatistics.js';
export { RevenueStatistics } from './dto/RevenueStatistics.js';
export type {
  RevenueTotals,
  RevenueTimeBucket,
  RevenueTypeBreakdown,
  RevenueCountryBreakdown,
  RevenueStateBreakdown,
  RevenueCurrencyBreakdown,
} from './dto/RevenueStatistics.js';
export { ComplianceEnrollment } from './dto/ComplianceEnrollment.js';
export type { ComplianceInvoiceContact } from './dto/ComplianceEnrollment.js';
export { ComplianceEnrollmentPage } from './dto/ComplianceEnrollmentPage.js';
export { ComplianceTransaction } from './dto/ComplianceTransaction.js';
export type {
  ComplianceTransactionInvoiceLine,
  ComplianceTransactionInvoiceLineTax,
  ComplianceTransactionDiscount,
  ComplianceTransactionInvoicePdf,
  ComplianceTransactionDeliveryCheck,
  ComplianceTransactionEurEquivalent,
} from './dto/ComplianceTransaction.js';
export { ComplianceOfferings } from './dto/ComplianceOfferings.js';
export type {
  ComplianceOffering,
  ComplianceOfferingPlan,
  ComplianceCoverageCountry,
} from './dto/ComplianceOfferings.js';
export { UsageSummary, UsageSummaryPage } from './dto/UsageSummary.js';
export type { UsageEvent } from './dto/UsageSummary.js';
export { ComplianceTransactionPage } from './dto/ComplianceTransactionPage.js';
export { ComplianceTaxReport } from './dto/ComplianceTaxReport.js';
export { ComplianceTaxReportPage } from './dto/ComplianceTaxReportPage.js';
export { SireneLookupResult } from './dto/SireneLookupResult.js';
export { RegistryCompany } from './dto/RegistryCompany.js';
export { PeppolLookupResult } from './dto/PeppolLookupResult.js';
export { ComplianceDeliveryDecision } from './dto/ComplianceDeliveryDecision.js';
export { EInvoicingQuota, EInvoicingQuotaPeriod } from './dto/EInvoicingQuota.js';
export type { EInvoicingQuotaTier } from './dto/EInvoicingQuota.js';
export { VatRates } from './dto/VatRates.js';
export type { VatRate } from './dto/VatRates.js';
export { ImportResult } from './dto/ImportResult.js';

// Enums
export { Environment, getBaseUrl } from './enums/Environment.js';
export type { Environment as EnvironmentType } from './enums/Environment.js';
export { ApiVersion } from './enums/ApiVersion.js';
export { Language } from './enums/Language.js';
export { RegisterFactsStatus, toRegisterFactsStatus } from './enums/RegisterFactsStatus.js';
export { LoginIdentifier } from './enums/LoginIdentifier.js';
export { VatState, getFailedVatStates, describeVatState } from './enums/VatState.js';
export {
  SmartEnrichmentStatus,
  toSmartEnrichmentStatus,
  describeSmartEnrichmentStatus,
} from './enums/SmartEnrichmentStatus.js';
export {
  SmartEnrichmentMode,
  toSmartEnrichmentMode,
  describeSmartEnrichmentMode,
} from './enums/SmartEnrichmentMode.js';
export {
  SmartEnrichmentRejectionReason,
  toSmartEnrichmentRejectionReason,
  describeSmartEnrichmentRejectionReason,
} from './enums/SmartEnrichmentRejectionReason.js';
export {
  ComplianceEnrollmentStatus,
  toComplianceEnrollmentStatus,
  describeComplianceEnrollmentStatus,
} from './enums/ComplianceEnrollmentStatus.js';
export {
  ComplianceTransactionState,
  toComplianceTransactionState,
  describeComplianceTransactionState,
} from './enums/ComplianceTransactionState.js';
export {
  ComplianceTransactionType,
  toComplianceTransactionType,
  describeComplianceTransactionType,
} from './enums/ComplianceTransactionType.js';
export {
  ComplianceTaxReportState,
  toComplianceTaxReportState,
  describeComplianceTaxReportState,
} from './enums/ComplianceTaxReportState.js';
export { ComplianceService, toComplianceService, describeComplianceService } from './enums/ComplianceService.js';
export {
  ComplianceDocumentType,
  toComplianceDocumentType,
  describeComplianceDocumentType,
} from './enums/ComplianceDocumentType.js';
export { ComplianceDeliveryAction } from './enums/ComplianceDeliveryAction.js';
export { ComplianceTaxCategory, parseComplianceTaxCategory } from './enums/ComplianceTaxCategory.js';
export { calculateInvoiceTotals } from './support/calculateInvoiceTotals.js';
export type { InvoiceTotals, InvoiceTotalsOptions } from './support/calculateInvoiceTotals.js';
export { ComplianceTax } from './support/complianceTax.js';
export { PeppolLookupStatus, toPeppolLookupStatus, describePeppolLookupStatus } from './enums/PeppolLookupStatus.js';

// Helpers
export { NorwegianOrgNumber } from './support/NorwegianOrgNumber.js';

// Webhooks
export {
  verifyWebhookSignature,
  constructWebhookEvent,
  parseWebhookSignatureHeader,
  computeWebhookSignature,
  generateWebhookSignatureHeader,
  WebhookSignatureVerificationError,
  WEBHOOK_SIGNATURE_HEADER,
  WEBHOOK_ID_HEADER,
  DEFAULT_WEBHOOK_TOLERANCE_SECONDS,
} from './webhooks/WebhookSignature.js';
export type {
  WebhookRawBody,
  WebhookSignatureHeaderInput,
  WebhookVerifyOptions,
  WebhookSignatureErrorReason,
  ParsedWebhookSignatureHeader,
} from './webhooks/WebhookSignature.js';
export { isTransactionBuyerRejected } from './webhooks/WebhookEvent.js';
export type {
  WebhookEventType,
  WebhookEventEnvelope,
  TaxoraWebhookEvent,
  VatWebhookObject,
  ComplianceLedgerWebhookObject,
  ComplianceTransactionWebhookObject,
  ComplianceTransactionPaymentWebhookObject,
  EnrichmentCompletedWebhookObject,
  EnrichmentUpdatedWebhookObject,
  TestWebhookObject,
  VatValidatedEvent,
  VatStateChangedEvent,
  ComplianceLedgerStateChangedEvent,
  ComplianceTransactionStateChangedEvent,
  ComplianceTransactionPaymentChangedEvent,
  EnrichmentCompletedEvent,
  EnrichmentUpdatedEvent,
  WebhookTestEvent,
} from './webhooks/WebhookEvent.js';

// Exceptions
export { TaxoraException } from './exceptions/TaxoraException.js';
export { AuthenticationException } from './exceptions/AuthenticationException.js';
export { HttpException } from './exceptions/HttpException.js';
export { ValidationException } from './exceptions/ValidationException.js';
export { describeApiError } from './exceptions/apiErrorMessage.js';

// Retries
export { RetryPolicy, type RetryPolicyOptions } from './http/RetryPolicy.js';

// HTTP
export type { TokenStorageInterface } from './http/TokenStorageInterface.js';
export { InMemoryTokenStorage } from './http/InMemoryTokenStorage.js';
export type { HttpClientInterface } from './http/HttpClientInterface.js';
export { FetchHttpClient } from './http/FetchHttpClient.js';
export { AuthRetryHttpClient } from './http/AuthRetryHttpClient.js';
