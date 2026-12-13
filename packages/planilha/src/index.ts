/**
 * Adaptador de planilha (ADR 0004): tabela ↔ bytes, em CSV e XLSX, e a planilha de levantamento
 * montada a partir do `core`. TypeScript puro: sem DOM, sem arquivo, sem rede.
 */
export { readCsv, writeCsv } from './csv';
export { neutralize, unneutralize } from './limits';
export { readXlsx } from './xlsx-read';
export { surveyCsv, surveyXlsx, readSurveyFile } from './survey';
export { tableCsv, tableXlsx } from './export';
