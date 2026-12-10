export {
  buildZohoAuthUrl,
  clearZohoTokenCache,
  exchangeZohoAuthorizationCode,
  getZohoAccessToken,
  getZohoConfig,
  getZohoRedirectUri,
  isZohoConfigured,
  ZOHO_DEFAULT_SCOPES,
  ZohoApiError,
  type ZohoCodeExchangeResult,
  type ZohoConfig,
  type ZohoRegion,
} from "./auth";

export {
  splitPersonName,
  syncLeadToZohoCrm,
  upsertZohoLead,
  type ZohoCrmSyncResult,
  type ZohoLeadInput,
  type ZohoRequestOptions,
} from "./crm";

export {
  createZohoBooksInvoice,
  findOrCreateZohoBooksCustomer,
  syncInvoiceToZohoBooks,
  type ZohoBooksCustomerInput,
  type ZohoBooksInvoiceInput,
  type ZohoBooksInvoiceLineItem,
  type ZohoBooksSyncResult,
} from "./books";

export { runAfterResponse } from "./background";
