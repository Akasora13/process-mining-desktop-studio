/**
 * Tauri IPC bridge and browser fallback engine for Process Mining Desktop Studio.
 * Seamlessly switches between native Tauri IPC commands and client-side execution.
 */

import { invoke } from '@tauri-apps/api/core';
import type {
  AttributeDistribution,
  CaseTransitionTiming,
  DfgEdge,
  DfgNode,
  EdgeDetailMetrics,
  EventRecord,
  FilterCriteria,
  FilterParams,
  NodeDetailMetrics,
  ParseCsvParams,
  ProcessMiningSummary,
  ProcessModelResult,
  SimulationToken,
  TraceVariant,
} from '../types/processMining';
import type {
  ConformanceAuditResult,
  ConformanceRule,
} from '../types/conformance';
import {
  evaluateConformance as evaluateConformanceFallback,
} from './conformanceEngine';

export type * from '../types/processMining';
export type * from '../types/conformance';

/**
 * Embedded sample dataset fallback matching `public/loan_application.csv`.
 * Ensures 100% functionality even in offline or file:// browser environments.
 */
export const DEFAULT_SAMPLE_CSV = `case_id,activity,timestamp,resource,loan_amount
CASE-101,Submit Application,2026-09-01 08:30:00,System,15000
CASE-101,Verify Identity & Documents,2026-09-01 09:15:00,Alice (Ops),15000
CASE-101,Check Credit Score,2026-09-01 09:20:00,Automated Credit Bureau,15000
CASE-101,Assess Loan Risk,2026-09-01 11:00:00,Charlie (Risk Analyst),15000
CASE-101,Manager Approval,2026-09-03 14:30:00,David (Branch Manager),15000
CASE-101,Approve Loan,2026-09-03 14:45:00,David (Branch Manager),15000
CASE-101,Send Loan Offer,2026-09-03 15:00:00,System,15000
CASE-101,Customer Accepted Offer,2026-09-04 10:20:00,Customer Portal,15000
CASE-101,Disburse Funds,2026-09-04 11:00:00,Payment Gateway,15000
CASE-102,Submit Application,2026-09-01 09:00:00,System,50000
CASE-102,Verify Identity & Documents,2026-09-01 10:30:00,Bob (Ops),50000
CASE-102,Check Credit Score,2026-09-01 10:35:00,Automated Credit Bureau,50000
CASE-102,Assess Loan Risk,2026-09-01 14:00:00,Emma (Senior Risk),50000
CASE-102,Manager Approval,2026-09-04 16:00:00,David (Branch Manager),50000
CASE-102,Approve Loan,2026-09-04 16:15:00,David (Branch Manager),50000
CASE-102,Send Loan Offer,2026-09-04 16:30:00,System,50000
CASE-102,Customer Accepted Offer,2026-09-05 09:00:00,Customer Portal,50000
CASE-102,Disburse Funds,2026-09-05 09:45:00,Payment Gateway,50000
CASE-103,Submit Application,2026-09-01 10:00:00,System,8000
CASE-103,Verify Identity & Documents,2026-09-01 11:15:00,Alice (Ops),8000
CASE-103,Check Credit Score,2026-09-01 11:20:00,Automated Credit Bureau,8000
CASE-103,Assess Loan Risk,2026-09-01 13:00:00,Charlie (Risk Analyst),8000
CASE-103,Manager Approval,2026-09-03 11:00:00,David (Branch Manager),8000
CASE-103,Approve Loan,2026-09-03 11:10:00,David (Branch Manager),8000
CASE-103,Send Loan Offer,2026-09-03 11:30:00,System,8000
CASE-103,Customer Declined Offer,2026-09-04 14:00:00,Customer Portal,8000
CASE-103,Cancel Application,2026-09-04 14:15:00,System,8000
CASE-104,Submit Application,2026-09-01 11:00:00,System,25000
CASE-104,Verify Identity & Documents,2026-09-01 13:00:00,Bob (Ops),25000
CASE-104,Request Additional Documents,2026-09-01 13:30:00,Bob (Ops),25000
CASE-104,Verify Identity & Documents,2026-09-02 10:00:00,Bob (Ops),25000
CASE-104,Check Credit Score,2026-09-02 10:10:00,Automated Credit Bureau,25000
CASE-104,Assess Loan Risk,2026-09-02 14:00:00,Charlie (Risk Analyst),25000
CASE-104,Manager Approval,2026-09-05 09:30:00,David (Branch Manager),25000
CASE-104,Approve Loan,2026-09-05 09:45:00,David (Branch Manager),25000
CASE-104,Send Loan Offer,2026-09-05 10:00:00,System,25000
CASE-104,Customer Accepted Offer,2026-09-06 11:00:00,Customer Portal,25000
CASE-104,Disburse Funds,2026-09-06 11:30:00,Payment Gateway,25000
CASE-105,Submit Application,2026-09-01 13:00:00,System,12000
CASE-105,Verify Identity & Documents,2026-09-01 14:00:00,Alice (Ops),12000
CASE-105,Check Credit Score,2026-09-01 14:05:00,Automated Credit Bureau,12000
CASE-105,Reject Loan,2026-09-01 14:10:00,Automated Risk Rule Engine,12000
CASE-106,Submit Application,2026-09-02 08:45:00,System,30000
CASE-106,Verify Identity & Documents,2026-09-02 09:30:00,Alice (Ops),30000
CASE-106,Check Credit Score,2026-09-02 09:35:00,Automated Credit Bureau,30000
CASE-106,Assess Loan Risk,2026-09-02 11:15:00,Emma (Senior Risk),30000
CASE-106,Manager Approval,2026-09-05 15:00:00,David (Branch Manager),30000
CASE-106,Approve Loan,2026-09-05 15:20:00,David (Branch Manager),30000
CASE-106,Send Loan Offer,2026-09-05 15:40:00,System,30000
CASE-106,Customer Accepted Offer,2026-09-07 10:15:00,Customer Portal,30000
CASE-106,Disburse Funds,2026-09-07 10:45:00,Payment Gateway,30000
CASE-107,Submit Application,2026-09-02 10:00:00,System,75000
CASE-107,Verify Identity & Documents,2026-09-02 11:00:00,Bob (Ops),75000
CASE-107,Check Credit Score,2026-09-02 11:05:00,Automated Credit Bureau,75000
CASE-107,Assess Loan Risk,2026-09-02 15:00:00,Emma (Senior Risk),75000
CASE-107,Manager Approval,2026-09-06 14:00:00,David (Branch Manager),75000
CASE-107,Request Additional Documents,2026-09-06 14:30:00,David (Branch Manager),75000
CASE-107,Verify Identity & Documents,2026-09-08 09:00:00,Bob (Ops),75000
CASE-107,Assess Loan Risk,2026-09-08 11:00:00,Emma (Senior Risk),75000
CASE-107,Manager Approval,2026-09-09 10:00:00,David (Branch Manager),75000
CASE-107,Approve Loan,2026-09-09 10:15:00,David (Branch Manager),75000
CASE-107,Send Loan Offer,2026-09-09 10:30:00,System,75000
CASE-107,Customer Accepted Offer,2026-09-10 13:00:00,Customer Portal,75000
CASE-107,Disburse Funds,2026-09-10 13:40:00,Payment Gateway,75000
CASE-108,Submit Application,2026-09-02 13:30:00,System,5000
CASE-108,Verify Identity & Documents,2026-09-02 14:15:00,Alice (Ops),5000
CASE-108,Check Credit Score,2026-09-02 14:20:00,Automated Credit Bureau,5000
CASE-108,Reject Loan,2026-09-02 14:25:00,Automated Risk Rule Engine,5000
CASE-109,Submit Application,2026-09-03 08:30:00,System,18000
CASE-109,Verify Identity & Documents,2026-09-03 09:15:00,Bob (Ops),18000
CASE-109,Check Credit Score,2026-09-03 09:20:00,Automated Credit Bureau,18000
CASE-109,Assess Loan Risk,2026-09-03 11:00:00,Charlie (Risk Analyst),18000
CASE-109,Manager Approval,2026-09-06 11:30:00,David (Branch Manager),18000
CASE-109,Approve Loan,2026-09-06 11:45:00,David (Branch Manager),18000
CASE-109,Send Loan Offer,2026-09-06 12:00:00,System,18000
CASE-109,Customer Accepted Offer,2026-09-07 09:30:00,Customer Portal,18000
CASE-109,Disburse Funds,2026-09-07 10:00:00,Payment Gateway,18000
CASE-110,Submit Application,2026-09-03 10:00:00,System,22000
CASE-110,Verify Identity & Documents,2026-09-03 11:00:00,Alice (Ops),22000
CASE-110,Check Credit Score,2026-09-03 11:05:00,Automated Credit Bureau,22000
CASE-110,Assess Loan Risk,2026-09-03 14:00:00,Charlie (Risk Analyst),22000
CASE-110,Manager Approval,2026-09-06 16:00:00,David (Branch Manager),22000
CASE-110,Approve Loan,2026-09-06 16:15:00,David (Branch Manager),22000
CASE-110,Send Loan Offer,2026-09-06 16:30:00,System,22000
CASE-110,Customer Accepted Offer,2026-09-08 14:00:00,Customer Portal,22000
CASE-110,Disburse Funds,2026-09-08 14:30:00,Payment Gateway,22000
CASE-111,Submit Application,2026-09-03 13:00:00,System,60000
CASE-111,Verify Identity & Documents,2026-09-03 14:00:00,Bob (Ops),60000
CASE-111,Check Credit Score,2026-09-03 14:10:00,Automated Credit Bureau,60000
CASE-111,Assess Loan Risk,2026-09-03 16:30:00,Emma (Senior Risk),60000
CASE-111,Manager Approval,2026-09-07 11:00:00,David (Branch Manager),60000
CASE-111,Reject Loan,2026-09-07 11:15:00,David (Branch Manager),60000
CASE-112,Submit Application,2026-09-04 09:00:00,System,10000
CASE-112,Verify Identity & Documents,2026-09-04 10:00:00,Alice (Ops),10000
CASE-112,Check Credit Score,2026-09-04 10:05:00,Automated Credit Bureau,10000
CASE-112,Assess Loan Risk,2026-09-04 11:30:00,Charlie (Risk Analyst),10000
CASE-112,Manager Approval,2026-09-07 14:00:00,David (Branch Manager),10000
CASE-112,Approve Loan,2026-09-07 14:10:00,David (Branch Manager),10000
CASE-112,Send Loan Offer,2026-09-07 14:30:00,System,10000
CASE-112,Customer Accepted Offer,2026-09-08 10:00:00,Customer Portal,10000
CASE-112,Disburse Funds,2026-09-08 10:30:00,Payment Gateway,10000
CASE-113,Submit Application,2026-09-04 11:00:00,System,14000
CASE-113,Verify Identity & Documents,2026-09-04 12:00:00,Bob (Ops),14000
CASE-113,Check Credit Score,2026-09-04 12:05:00,Automated Credit Bureau,14000
CASE-113,Assess Loan Risk,2026-09-04 14:00:00,Charlie (Risk Analyst),14000
CASE-113,Manager Approval,2026-09-07 16:30:00,David (Branch Manager),14000
CASE-113,Approve Loan,2026-09-07 16:40:00,David (Branch Manager),14000
CASE-113,Send Loan Offer,2026-09-07 17:00:00,System,14000
CASE-113,Customer Declined Offer,2026-09-09 11:00:00,Customer Portal,14000
CASE-113,Cancel Application,2026-09-09 11:15:00,System,14000
CASE-114,Submit Application,2026-09-05 08:30:00,System,20000
CASE-114,Verify Identity & Documents,2026-09-05 09:15:00,Alice (Ops),20000
CASE-114,Check Credit Score,2026-09-05 09:20:00,Automated Credit Bureau,20000
CASE-114,Assess Loan Risk,2026-09-05 11:00:00,Charlie (Risk Analyst),20000
CASE-114,Manager Approval,2026-09-08 14:00:00,David (Branch Manager),20000
CASE-114,Approve Loan,2026-09-08 14:15:00,David (Branch Manager),20000
CASE-114,Send Loan Offer,2026-09-08 14:30:00,System,20000
CASE-114,Customer Accepted Offer,2026-09-09 15:00:00,Customer Portal,20000
CASE-114,Disburse Funds,2026-09-09 15:30:00,Payment Gateway,20000
CASE-115,Submit Application,2026-09-05 10:00:00,System,35000
CASE-115,Verify Identity & Documents,2026-09-05 11:00:00,Bob (Ops),35000
CASE-115,Request Additional Documents,2026-09-05 11:30:00,Bob (Ops),35000
CASE-115,Verify Identity & Documents,2026-09-07 09:00:00,Bob (Ops),35000
CASE-115,Check Credit Score,2026-09-07 09:10:00,Automated Credit Bureau,35000
CASE-115,Assess Loan Risk,2026-09-07 14:00:00,Emma (Senior Risk),35000
CASE-115,Manager Approval,2026-09-10 10:00:00,David (Branch Manager),35000
CASE-115,Approve Loan,2026-09-10 10:15:00,David (Branch Manager),35000
CASE-115,Send Loan Offer,2026-09-10 10:30:00,System,35000
CASE-115,Customer Accepted Offer,2026-09-11 11:00:00,Customer Portal,35000
CASE-115,Disburse Funds,2026-09-11 11:30:00,Payment Gateway,35000`;

/**
 * Embedded sample dataset fallback matching `public/pizza_orders.csv`.
 * Demonstrates hospitality and logistics domain with parallel baking and remake cycles.
 */
export const DEFAULT_PIZZA_SAMPLE_CSV = `order_id,task_name,event_time,staff_or_station,order_value
PZ-201,Order Placed Online,2026-10-15 18:05:00,Mobile App,125000
PZ-201,Confirm Order & Payment,2026-10-15 18:06:00,Payment Gateway,125000
PZ-201,Prepare Dough & Toppings,2026-10-15 18:08:00,Chef Marco,125000
PZ-201,Bake in Stone Oven,2026-10-15 18:15:00,Oven Master Mario,125000
PZ-201,Quality Inspection,2026-10-15 18:27:00,Chef Marco,125000
PZ-201,Box & Package Order,2026-10-15 18:28:00,Packaging Station,125000
PZ-201,Assign Delivery Driver,2026-10-15 18:32:00,Dispatch System,125000
PZ-201,Driver Out for Delivery,2026-10-15 18:35:00,Driver Kevin,125000
PZ-201,Order Delivered,2026-10-15 18:55:00,Driver Kevin,125000
PZ-202,Order Placed Online,2026-10-15 18:10:00,Website,180000
PZ-202,Confirm Order & Payment,2026-10-15 18:11:00,Payment Gateway,180000
PZ-202,Prepare Dough & Toppings,2026-10-15 18:14:00,Chef Luigi,180000
PZ-202,Bake in Stone Oven,2026-10-15 18:22:00,Oven Master Mario,180000
PZ-202,Quality Inspection,2026-10-15 18:35:00,Chef Luigi,180000
PZ-202,Box & Package Order,2026-10-15 18:36:00,Packaging Station,180000
PZ-202,Assign Delivery Driver,2026-10-15 19:15:00,Dispatch System,180000
PZ-202,Driver Out for Delivery,2026-10-15 19:20:00,Driver Budi,180000
PZ-202,Order Delivered,2026-10-15 19:42:00,Driver Budi,180000
PZ-203,Dine-in Order Placed,2026-10-15 18:15:00,Waiter Sarah,95000
PZ-203,Confirm Order & Payment,2026-10-15 18:16:00,POS Terminal,95000
PZ-203,Prepare Dough & Toppings,2026-10-15 18:18:00,Chef Marco,95000
PZ-203,Bake in Stone Oven,2026-10-15 18:25:00,Oven Master Mario,95000
PZ-203,Quality Inspection,2026-10-15 18:37:00,Chef Marco,95000
PZ-203,Serve at Table,2026-10-15 18:39:00,Waiter Sarah,95000
PZ-204,Order Placed Online,2026-10-15 18:20:00,Mobile App,150000
PZ-204,Confirm Order & Payment,2026-10-15 18:21:00,Payment Gateway,150000
PZ-204,Prepare Dough & Toppings,2026-10-15 18:24:00,Chef Luigi,150000
PZ-204,Bake in Stone Oven,2026-10-15 18:32:00,Oven Master Mario,150000
PZ-204,Quality Inspection,2026-10-15 18:45:00,Chef Luigi,150000
PZ-204,Inspection Failed - Remake,2026-10-15 18:46:00,Chef Luigi,150000
PZ-204,Prepare Dough & Toppings,2026-10-15 18:48:00,Chef Luigi,150000
PZ-204,Bake in Stone Oven,2026-10-15 18:55:00,Oven Master Mario,150000
PZ-204,Quality Inspection,2026-10-15 19:07:00,Chef Luigi,150000
PZ-204,Box & Package Order,2026-10-15 19:08:00,Packaging Station,150000
PZ-204,Assign Delivery Driver,2026-10-15 19:12:00,Dispatch System,150000
PZ-204,Driver Out for Delivery,2026-10-15 19:16:00,Driver Kevin,150000
PZ-204,Order Delivered,2026-10-15 19:35:00,Driver Kevin,150000
PZ-205,Takeaway Order Placed,2026-10-15 18:25:00,Cashier Lisa,85000
PZ-205,Confirm Order & Payment,2026-10-15 18:26:00,Cashier Lisa,85000
PZ-205,Prepare Dough & Toppings,2026-10-15 18:28:00,Chef Marco,85000
PZ-205,Bake in Stone Oven,2026-10-15 18:35:00,Oven Master Mario,85000
PZ-205,Quality Inspection,2026-10-15 18:47:00,Chef Marco,85000
PZ-205,Box & Package Order,2026-10-15 18:48:00,Packaging Station,85000
PZ-205,Customer Collected,2026-10-15 18:52:00,Counter Pick-up,85000
PZ-206,Order Placed Online,2026-10-15 18:30:00,Website,210000
PZ-206,Confirm Order & Payment,2026-10-15 18:31:00,Payment Gateway,210000
PZ-206,Prepare Dough & Toppings,2026-10-15 18:35:00,Chef Luigi,210000
PZ-206,Bake in Stone Oven,2026-10-15 18:45:00,Oven Master Mario,210000
PZ-206,Quality Inspection,2026-10-15 18:58:00,Chef Luigi,210000
PZ-206,Box & Package Order,2026-10-15 18:59:00,Packaging Station,210000
PZ-206,Assign Delivery Driver,2026-10-15 19:35:00,Dispatch System,210000
PZ-206,Driver Out for Delivery,2026-10-15 19:38:00,Driver Budi,210000
PZ-206,Order Delivered,2026-10-15 19:59:00,Driver Budi,210000
PZ-207,Order Placed Online,2026-10-15 18:40:00,Mobile App,320000
PZ-207,Confirm Order & Payment,2026-10-15 18:41:00,Payment Gateway,320000
PZ-207,Ingredient Out of Stock,2026-10-15 18:44:00,Inventory Check,320000
PZ-207,Order Cancelled,2026-10-15 18:45:00,Call Center Rep,320000
PZ-207,Refund Processed,2026-10-15 18:48:00,Finance System,320000
PZ-208,Order Placed Online,2026-10-15 18:45:00,Website,110000
PZ-208,Confirm Order & Payment,2026-10-15 18:46:00,Payment Gateway,110000
PZ-208,Prepare Dough & Toppings,2026-10-15 18:48:00,Chef Marco,110000
PZ-208,Bake in Stone Oven,2026-10-15 18:55:00,Oven Master Mario,110000
PZ-208,Quality Inspection,2026-10-15 19:07:00,Chef Marco,110000
PZ-208,Box & Package Order,2026-10-15 19:08:00,Packaging Station,110000
PZ-208,Assign Delivery Driver,2026-10-15 19:10:00,Dispatch System,110000
PZ-208,Driver Out for Delivery,2026-10-15 19:14:00,Driver Alex,110000
PZ-208,Order Delivered,2026-10-15 19:32:00,Driver Alex,110000
PZ-209,Dine-in Order Placed,2026-10-15 18:50:00,Waiter Sarah,145000
PZ-209,Confirm Order & Payment,2026-10-15 18:51:00,POS Terminal,145000
PZ-209,Prepare Dough & Toppings,2026-10-15 18:54:00,Chef Luigi,145000
PZ-209,Bake in Stone Oven,2026-10-15 19:02:00,Oven Master Mario,145000
PZ-209,Quality Inspection,2026-10-15 19:15:00,Chef Luigi,145000
PZ-209,Serve at Table,2026-10-15 19:17:00,Waiter Sarah,145000
PZ-210,Takeaway Order Placed,2026-10-15 18:55:00,Cashier Lisa,165000
PZ-210,Confirm Order & Payment,2026-10-15 18:56:00,Cashier Lisa,165000
PZ-210,Prepare Dough & Toppings,2026-10-15 18:59:00,Chef Marco,165000
PZ-210,Bake in Stone Oven,2026-10-15 19:08:00,Oven Master Mario,165000
PZ-210,Quality Inspection,2026-10-15 19:20:00,Chef Marco,165000
PZ-210,Box & Package Order,2026-10-15 19:21:00,Packaging Station,165000
PZ-210,Customer Collected,2026-10-15 19:26:00,Counter Pick-up,165000
PZ-211,Order Placed Online,2026-10-15 19:00:00,Mobile App,135000
PZ-211,Confirm Order & Payment,2026-10-15 19:01:00,Payment Gateway,135000
PZ-211,Prepare Dough & Toppings,2026-10-15 19:04:00,Chef Luigi,135000
PZ-211,Bake in Stone Oven,2026-10-15 19:12:00,Oven Master Mario,135000
PZ-211,Quality Inspection,2026-10-15 19:25:00,Chef Luigi,135000
PZ-211,Box & Package Order,2026-10-15 19:26:00,Packaging Station,135000
PZ-211,Assign Delivery Driver,2026-10-15 20:05:00,Dispatch System,135000
PZ-211,Driver Out for Delivery,2026-10-15 20:08:00,Driver Alex,135000
PZ-211,Order Delivered,2026-10-15 20:30:00,Driver Alex,135000
PZ-212,Order Placed Online,2026-10-15 19:05:00,Website,140000
PZ-212,Confirm Order & Payment,2026-10-15 19:06:00,Payment Gateway,140000
PZ-212,Prepare Dough & Toppings,2026-10-15 19:09:00,Chef Marco,140000
PZ-212,Bake in Stone Oven,2026-10-15 19:18:00,Oven Master Mario,140000
PZ-212,Quality Inspection,2026-10-15 19:30:00,Chef Marco,140000
PZ-212,Box & Package Order,2026-10-15 19:31:00,Packaging Station,140000
PZ-212,Assign Delivery Driver,2026-10-15 19:34:00,Dispatch System,140000
PZ-212,Driver Out for Delivery,2026-10-15 19:38:00,Driver Kevin,140000
PZ-212,Order Delivered,2026-10-15 19:58:00,Driver Kevin,140000`;

export interface SampleDatasetConfig {
  id: 'loan' | 'pizza';
  name: string;
  filename: string;
  content: string;
  caseCol: string;
  activityCol: string;
  timeCol: string;
  resourceCol?: string;
  additionalCols?: string[];
  description: string;
  caseCount: number;
  eventCount: number;
}

export const SAMPLE_DATASETS: Record<'loan' | 'pizza', SampleDatasetConfig> = {
  loan: {
    id: 'loan',
    name: 'Loan Application Process',
    filename: 'loan_application.csv',
    content: DEFAULT_SAMPLE_CSV,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    resourceCol: 'resource',
    additionalCols: ['loan_amount'],
    description: 'Banking process with rework loops and risk assessment bottlenecks.',
    caseCount: 15,
    eventCount: 135,
  },
  pizza: {
    id: 'pizza',
    name: 'Pizza Orders Fulfillment',
    filename: 'pizza_orders.csv',
    content: DEFAULT_PIZZA_SAMPLE_CSV,
    caseCol: 'order_id',
    activityCol: 'task_name',
    timeCol: 'event_time',
    resourceCol: 'staff_or_station',
    additionalCols: ['order_value'],
    description: 'Hospitality & logistics with parallel baking, delivery, and remake cycles.',
    caseCount: 12,
    eventCount: 98,
  },
};

/**
 * Checks if the application is running inside a Tauri runtime environment.
 */
export function isTauriEnvironment(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  return Boolean(
    (window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ ||
    (window as unknown as { __TAURI__?: unknown }).__TAURI__
  );
}

/**
 * Strips quotes and trims whitespace from a string.
 */
function cleanStr(s: string): string {
  return s.trim().replace(/^["'](.*)["']$/, '$1').trim();
}

/**
 * Formats a duration in seconds into human-readable representation:
 * e.g. "30s", "45m", "4h 15m", "3.2d".
 * Mirrors Rust `format_duration` in `src-tauri/src/process_mining.rs`.
 */
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return '0s';
  }

  const totalSecs = Math.round(seconds);
  if (totalSecs < 60) {
    return `${totalSecs}s`;
  }

  if (totalSecs < 3600) {
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    if (secs === 0) {
      return `${mins}m`;
    }
    return `${mins}m ${secs}s`;
  }

  if (totalSecs < 86400) {
    let hours = Math.floor(totalSecs / 3600);
    const remSecs = totalSecs % 3600;
    let mins = Math.round(remSecs / 60);
    if (mins === 60) {
      hours += 1;
      mins = 0;
    }
    if (hours >= 24) {
      const days = totalSecs / 86400;
      return `${days.toFixed(1)}d`;
    }
    if (mins === 0) {
      return `${hours}h`;
    }
    return `${hours}h ${mins}m`;
  }

  const days = totalSecs / 86400;
  return `${days.toFixed(1)}d`;
}

/**
 * Computes median value of an array of durations.
 * Mirrors Rust `calculate_median` in `src-tauri/src/process_mining.rs`.
 */
export function calculateMedian(durations: number[]): number {
  if (durations.length === 0) {
    return 0.0;
  }
  const sorted = [...durations].sort((a, b) => a - b);
  const len = sorted.length;
  if (len % 2 === 1) {
    return sorted[Math.floor(len / 2)];
  }
  return (sorted[Math.floor(len / 2) - 1] + sorted[Math.floor(len / 2)]) / 2.0;
}

/**
 * Parses flexible timestamp formats:
 * - Unix epoch (seconds <= 10 digits, milliseconds <= 13 digits)
 * - ISO8601 / RFC3339 ("YYYY-MM-DDTHH:mm:ssZ" / "YYYY-MM-DD HH:mm:ssZ")
 * - Standard 24h: "YYYY-MM-DD HH:mm:ss[.SSS]", "YYYY/MM/DD HH:mm:ss", "DD/MM/YYYY HH:mm:ss"
 * - 12h AM/PM formats: "YYYY-MM-DD hh:mm:ss AM/PM", "MM/DD/YYYY hh:mm:ss AM/PM"
 * - Date-only formats: "YYYY-MM-DD", "DD/MM/YYYY" (defaulting to 00:00:00)
 */
export function parseFlexibleTimestamp(val: string): Date {
  const s = cleanStr(val);
  if (!s) {
    throw new Error('Empty timestamp');
  }

  // 1. Unix epoch
  if (/^\d+$/.test(s)) {
    const epoch = parseInt(s, 10);
    if (s.length <= 10 && epoch > 0) {
      return new Date(epoch * 1000);
    }
    if (s.length <= 13 && epoch > 0) {
      return new Date(epoch);
    }
  }

  // 2. RFC3339 / ISO8601 with space before timezone: "2026-09-01 08:30:00Z"
  if (/^\d{4}-\d{2}-\d{2}\s\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})$/i.test(s)) {
    const iso = s.replace(' ', 'T');
    const d = new Date(iso);
    if (!isNaN(d.getTime())) return d;
  }

  // 3. 12-hour AM/PM formats
  const ampmRegex = /^(\d{1,4})[-/.](\d{1,2})[-/.](\d{1,4})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?)?\s*(AM|PM)$/i;
  const ampmMatch = s.match(ampmRegex);
  if (ampmMatch) {
    const p1 = parseInt(ampmMatch[1], 10);
    const p2 = parseInt(ampmMatch[2], 10);
    const p3 = parseInt(ampmMatch[3], 10);
    let hours = ampmMatch[4] ? parseInt(ampmMatch[4], 10) : 0;
    const minutes = ampmMatch[5] ? parseInt(ampmMatch[5], 10) : 0;
    const seconds = ampmMatch[6] ? parseInt(ampmMatch[6], 10) : 0;
    const ms = ampmMatch[7] ? parseInt(ampmMatch[7].padEnd(3, '0').slice(0, 3), 10) : 0;
    const isPM = ampmMatch[8].toUpperCase() === 'PM';

    if (isPM && hours < 12) hours += 12;
    if (!isPM && hours === 12) hours = 0;

    let year = 0;
    let month = 0;
    let day = 0;
    if (p1 > 1000) {
      year = p1;
      month = p2 - 1;
      day = p3;
    } else if (p3 > 1000) {
      year = p3;
      if (p1 > 12) {
        day = p1;
        month = p2 - 1;
      } else {
        month = p1 - 1;
        day = p2;
      }
    }
    const d = new Date(year, month, day, hours, minutes, seconds, ms);
    if (!isNaN(d.getTime())) return d;
  }

  // 4. ISO8601 / standard YYYY-MM-DD [HH:mm[:ss[.SSS]]]
  const ymdRegex = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?)?(?:(Z)|([+-]\d{2}(?::?\d{2})?))?$/i;
  const ymdMatch = s.match(ymdRegex);
  if (ymdMatch) {
    const year = parseInt(ymdMatch[1], 10);
    const month = parseInt(ymdMatch[2], 10) - 1;
    const day = parseInt(ymdMatch[3], 10);
    const hours = ymdMatch[4] ? parseInt(ymdMatch[4], 10) : 0;
    const minutes = ymdMatch[5] ? parseInt(ymdMatch[5], 10) : 0;
    const seconds = ymdMatch[6] ? parseInt(ymdMatch[6], 10) : 0;
    const ms = ymdMatch[7] ? parseInt(ymdMatch[7].padEnd(3, '0').slice(0, 3), 10) : 0;
    const isUtc = Boolean(ymdMatch[8]);
    const offset = ymdMatch[9];

    if (isUtc) {
      return new Date(Date.UTC(year, month, day, hours, minutes, seconds, ms));
    }
    if (offset) {
      const d = new Date(s.replace(' ', 'T'));
      if (!isNaN(d.getTime())) return d;
    } else {
      const d = new Date(year, month, day, hours, minutes, seconds, ms);
      if (!isNaN(d.getTime())) return d;
    }
  }

  // 5. Day-First or Month-First: DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  const dmyRegex = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?)?$/;
  const dmyMatch = s.match(dmyRegex);
  if (dmyMatch) {
    const p1 = parseInt(dmyMatch[1], 10);
    const p2 = parseInt(dmyMatch[2], 10);
    const year = parseInt(dmyMatch[3], 10);
    const hours = dmyMatch[4] ? parseInt(dmyMatch[4], 10) : 0;
    const minutes = dmyMatch[5] ? parseInt(dmyMatch[5], 10) : 0;
    const seconds = dmyMatch[6] ? parseInt(dmyMatch[6], 10) : 0;
    const ms = dmyMatch[7] ? parseInt(dmyMatch[7].padEnd(3, '0').slice(0, 3), 10) : 0;

    let day = p1;
    let month = p2 - 1;
    if (p1 <= 12 && p2 > 12) {
      month = p1 - 1;
      day = p2;
    }
    const d = new Date(year, month, day, hours, minutes, seconds, ms);
    if (!isNaN(d.getTime())) return d;
  }

  // 6. Generic JS Date.parse fallback
  const parsed = Date.parse(s);
  if (!isNaN(parsed)) {
    return new Date(parsed);
  }

  throw new Error(`Unable to parse timestamp: '${s}'`);
}

/**
 * Detects the delimiter (',', ';', '\t', '|') from CSV content.
 * Mirrors Rust `detect_delimiter` in `src-tauri/src/process_mining.rs`.
 */
export function detectDelimiter(csvContent: string, caseCol: string, activityCol: string): string {
  const clean = csvContent.replace(/^\uFEFF/, '').trimStart();
  const candidates = [',', ';', '\t', '|'];
  const firstLine = clean.split(/\r?\n/).find(l => l.trim().length > 0) || '';

  const targetCase = cleanStr(caseCol).toLowerCase();
  const targetAct = cleanStr(activityCol).toLowerCase();

  // 1. If candidate delimiter parses headers containing case_col & activity_col, use it!
  for (const delim of candidates) {
    const tokens = firstLine.split(delim).map(t => cleanStr(t).toLowerCase());
    if (tokens.includes(targetCase) && tokens.includes(targetAct)) {
      return delim;
    }
  }

  // 2. Frequency fallback on the first line
  let bestDelim = ',';
  let maxCount = 0;
  for (const delim of candidates) {
    let count = 0;
    for (let i = 0; i < firstLine.length; i++) {
      if (firstLine[i] === delim) {
        count++;
      }
    }
    if (count > maxCount) {
      maxCount = count;
      bestDelim = delim;
    }
  }

  return bestDelim;
}

/**
 * Robust RFC-4180 CSV parser supporting quoted values, escaped quotes, and multiple delimiters.
 */
export function parseCsvRows(csvContent: string, delimiter: string): string[][] {
  const clean = csvContent.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const char = clean[i];

    if (inQuotes) {
      if (char === '"') {
        if (i + 1 < clean.length && clean[i + 1] === '"') {
          currentCell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentCell += char;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
      } else if (char === delimiter) {
        currentRow.push(cleanStr(currentCell));
        currentCell = '';
      } else if (char === '\r') {
        if (i + 1 < clean.length && clean[i + 1] === '\n') {
          i++;
        }
        currentRow.push(cleanStr(currentCell));
        rows.push(currentRow);
        currentRow = [];
        currentCell = '';
      } else if (char === '\n') {
        currentRow.push(cleanStr(currentCell));
        rows.push(currentRow);
        currentRow = [];
        currentCell = '';
      } else {
        currentCell += char;
      }
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(cleanStr(currentCell));
    rows.push(currentRow);
  }

  return rows.filter(row => row.some(cell => cell.length > 0));
}

/**
 * Parses raw CSV string into strongly typed EventRecords.
 * Mirrors Rust `parse_csv_to_events` in `src-tauri/src/process_mining.rs`.
 */
export function parseCsvToEvents(
  csvContent: string,
  caseCol: string,
  activityCol: string,
  timeCol: string,
  resourceCol?: string | string[],
  additionalCols?: string[]
): EventRecord[] {
  const delimiter = detectDelimiter(csvContent, caseCol, activityCol);
  const rows = parseCsvRows(csvContent, delimiter);

  if (rows.length === 0) {
    throw new Error('CSV headers are empty');
  }

  const headers = rows[0];

  const findColIndex = (name: string): number => {
    const target = cleanStr(name);
    const targetLower = target.toLowerCase();
    const exact = headers.findIndex(h => cleanStr(h) === target);
    if (exact !== -1) return exact;
    return headers.findIndex(h => cleanStr(h).toLowerCase() === targetLower);
  };

  const caseIdx = findColIndex(caseCol);
  if (caseIdx === -1) {
    throw new Error(`Case column '${caseCol}' not found in CSV headers: [${headers.join(', ')}]`);
  }

  const actIdx = findColIndex(activityCol);
  if (actIdx === -1) {
    throw new Error(`Activity column '${activityCol}' not found in CSV headers: [${headers.join(', ')}]`);
  }

  const timeIdx = findColIndex(timeCol);
  if (timeIdx === -1) {
    throw new Error(`Timestamp column '${timeCol}' not found in CSV headers: [${headers.join(', ')}]`);
  }

  const rawResourceCols = Array.isArray(resourceCol)
    ? resourceCol
    : resourceCol
    ? resourceCol.split(/[,;]/).map(s => cleanStr(s)).filter(Boolean)
    : [];

  const resourceIndices: number[] = [];
  for (const rc of rawResourceCols) {
    const idx = findColIndex(rc);
    if (idx !== -1 && !resourceIndices.includes(idx)) {
      resourceIndices.push(idx);
    }
  }

  if (resourceIndices.length === 0) {
    for (const cand of ['resource', 'org:resource', 'user', 'role', 'staff_or_station']) {
      const idx = findColIndex(cand);
      if (idx !== -1 && !resourceIndices.includes(idx)) {
        resourceIndices.push(idx);
        break;
      }
    }
  }

  // Discover all custom attribute column indices
  const attributeIndices: { name: string; idx: number }[] = [];
  for (let i = 0; i < headers.length; i++) {
    if (i !== caseIdx && i !== actIdx && i !== timeIdx && !resourceIndices.includes(i)) {
      const colName = cleanStr(headers[i]);
      if (colName) {
        if (!additionalCols || additionalCols.length === 0 || additionalCols.some(c => c.toLowerCase() === colName.toLowerCase())) {
          attributeIndices.push({ name: colName, idx: i });
        }
      }
    }
  }

  const records: EventRecord[] = [];
  const dataRows = rows.slice(1);

  for (let r = 0; r < dataRows.length; r++) {
    const row = dataRows[r];
    const rowNum = r + 2;

    const caseId = row[caseIdx] ? cleanStr(row[caseIdx]) : '';
    const activity = row[actIdx] ? cleanStr(row[actIdx]) : '';
    const timeStr = row[timeIdx] ? cleanStr(row[timeIdx]) : '';

    if (!caseId && !activity && !timeStr) {
      continue;
    }

    if (!caseId) {
      throw new Error(`Row ${rowNum}: Missing case_id`);
    }
    if (!activity) {
      throw new Error(`Row ${rowNum}: Missing activity`);
    }
    if (!timeStr) {
      throw new Error(`Row ${rowNum}: Missing timestamp`);
    }

    let timestamp: Date;
    try {
      timestamp = parseFlexibleTimestamp(timeStr);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      throw new Error(`Row ${rowNum}: ${msg}`);
    }

    const collectedResources: string[] = [];
    for (const rIdx of resourceIndices) {
      if (row[rIdx] !== undefined) {
        const val = cleanStr(row[rIdx]);
        if (val) {
          const parts = val.split(/[,;/]/).map(p => cleanStr(p)).filter(Boolean);
          for (const p of parts) {
            if (!collectedResources.includes(p)) {
              collectedResources.push(p);
            }
          }
        }
      }
    }
    const resource = collectedResources.length > 0 ? collectedResources.join(', ') : undefined;

    let attributes: Record<string, string | number> | undefined = undefined;
    if (attributeIndices.length > 0) {
      attributes = {};
      for (const attr of attributeIndices) {
        if (row[attr.idx] !== undefined) {
          const valStr = cleanStr(row[attr.idx]);
          if (valStr !== '') {
            const num = Number(valStr);
            attributes[attr.name] = !isNaN(num) && valStr.trim() !== '' ? num : valStr;
          }
        }
      }
    }

    records.push({
      case_id: caseId,
      activity,
      timestamp,
      resource: resource || undefined,
      attributes,
    });
  }

  return records;
}

function compareStringArrays(a: string[], b: string[]): number {
  const minLen = Math.min(a.length, b.length);
  for (let i = 0; i < minLen; i++) {
    const cmp = a[i].localeCompare(b[i]);
    if (cmp !== 0) return cmp;
  }
  return a.length - b.length;
}

/**
 * Slices the event log according to multi-dimensional filter criteria.
 * Cases that do not satisfy all criteria are dropped completely as entire traces.
 */
export function sliceEventLog(
  events: EventRecord[],
  filter?: FilterCriteria
): EventRecord[] {
  if (!filter) return events;

  // 1. Group events by case_id, preserving encounter order
  const caseMap = new Map<string, EventRecord[]>();
  for (const ev of events) {
    let arr = caseMap.get(ev.case_id);
    if (!arr) {
      arr = [];
      caseMap.set(ev.case_id, arr);
    }
    arr.push(ev);
  }

  // 2. Evaluate criteria per case
  const retainedCaseIds = new Set<string>();

  for (const [caseId, cEvents] of caseMap.entries()) {
    if (cEvents.length === 0) continue;

    // Check caseIds filter
    if (filter.caseIds && filter.caseIds.length > 0) {
      if (!filter.caseIds.includes(caseId)) continue;
    }

    // Sort case events chronologically
    cEvents.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    const activities = cEvents.map(e => e.activity);
    const actSet = new Set(activities);

    // Mandatory activities (CONTAINS)
    if (filter.mandatoryActivities && filter.mandatoryActivities.length > 0) {
      const containsAll = filter.mandatoryActivities.every(act => actSet.has(act));
      if (!containsAll) continue;
    }

    // Excluded activities (EXCLUDES)
    if (filter.excludedActivities && filter.excludedActivities.length > 0) {
      const containsAny = filter.excludedActivities.some(act => actSet.has(act));
      if (containsAny) continue;
    }

    // Process endpoints
    if (filter.startActivities && filter.startActivities.length > 0) {
      if (!filter.startActivities.includes(activities[0])) continue;
    }
    if (filter.endActivities && filter.endActivities.length > 0) {
      if (!filter.endActivities.includes(activities[activities.length - 1])) continue;
    }

    // Date range filter
    const startSec = Math.floor(cEvents[0].timestamp.getTime() / 1000);
    const endSec = Math.floor(cEvents[cEvents.length - 1].timestamp.getTime() / 1000);
    if (filter.dateRange && filter.dateRange.length === 2) {
      const [rMin, rMax] = filter.dateRange;
      if (endSec < rMin || startSec > rMax) continue;
    }

    // Duration filter
    const durationSec = Math.max(0, (cEvents[cEvents.length - 1].timestamp.getTime() - cEvents[0].timestamp.getTime()) / 1000);
    if (filter.minDurationSeconds !== undefined && durationSec < filter.minDurationSeconds) {
      continue;
    }
    if (filter.maxDurationSeconds !== undefined && durationSec > filter.maxDurationSeconds) {
      continue;
    }

    retainedCaseIds.add(caseId);
  }

  return events.filter(e => retainedCaseIds.has(e.case_id));
}

/**
 * Builds the complete process model (nodes, edges, variants, summary).
 * Implements filtering by activityPct, pathPct, selectedVariant, smartSliders, and filterCriteria.
 * Mirrors Rust `build_process_model_extended` in `src-tauri/src/process_mining.rs`.
 */
export function buildProcessModel(
  events: EventRecord[],
  activityPct = 1.0,
  pathPct = 1.0,
  selectedVariant: number | null = null,
  smartSliders = false,
  filterCriteria?: FilterCriteria
): ProcessModelResult {
  if (filterCriteria) {
    events = sliceEventLog(events, filterCriteria);
  }

  if (events.length === 0) {
    return {
      summary: {
        total_cases: 0,
        total_events: 0,
        total_activities: 0,
        total_variants: 0,
        avg_case_duration_seconds: 0,
        human_avg_case_duration: '0s',
      },
      nodes: [],
      edges: [],
      variants: [],
      edgeDetails: [],
      nodeDetails: [],
      simulationTokens: [],
      filterCriteria,
      edge_details: [],
      node_details: [],
      simulation_tokens: [],
      filter_criteria: filterCriteria,
    };
  }

  // 1. Group events by case_id, preserving encounter order
  const caseOrder: string[] = [];
  const caseEventsMap = new Map<string, EventRecord[]>();

  for (const ev of events) {
    if (!caseEventsMap.has(ev.case_id)) {
      caseOrder.push(ev.case_id);
      caseEventsMap.set(ev.case_id, []);
    }
    caseEventsMap.get(ev.case_id)!.push(ev);
  }

  // 2. Sort each case's events chronologically (stable sort)
  for (const cEvents of caseEventsMap.values()) {
    cEvents.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  }

  // 3. Extract variants and calculate case durations across ALL cases
  const variantGroups = new Map<string, { trace: string[]; caseIds: string[]; durations: number[] }>();
  const allCaseDurations: number[] = [];
  const uniqueActivitiesSet = new Set<string>();

  for (const caseId of caseOrder) {
    const cEvents = caseEventsMap.get(caseId)!;
    const trace = cEvents.map(e => e.activity);
    for (const act of trace) {
      uniqueActivitiesSet.add(act);
    }

    let caseDuration = 0;
    if (cEvents.length > 1) {
      const startT = cEvents[0].timestamp.getTime();
      const endT = cEvents[cEvents.length - 1].timestamp.getTime();
      caseDuration = Math.max(0, (endT - startT) / 1000.0);
    }

    allCaseDurations.push(caseDuration);

    const traceKey = JSON.stringify(trace);
    let group = variantGroups.get(traceKey);
    if (!group) {
      group = { trace, caseIds: [], durations: [] };
      variantGroups.set(traceKey, group);
    }
    group.caseIds.push(caseId);
    group.durations.push(caseDuration);
  }

  const totalCases = caseOrder.length;
  const totalEvents = events.length;
  const totalActivities = uniqueActivitiesSet.size;
  const totalVariants = variantGroups.size;

  const avgCaseDurationSeconds =
    totalCases > 0 ? allCaseDurations.reduce((a, b) => a + b, 0) / totalCases : 0;
  const humanAvgCaseDuration = formatDuration(avgCaseDurationSeconds);

  const summary: ProcessMiningSummary = {
    total_cases: totalCases,
    total_events: totalEvents,
    total_activities: totalActivities,
    total_variants: totalVariants,
    avg_case_duration_seconds: avgCaseDurationSeconds,
    human_avg_case_duration: humanAvgCaseDuration,
  };

  // Sort variants by case count descending, then trace length ascending, then trace contents
  const sortedVariantsRaw = Array.from(variantGroups.values());
  sortedVariantsRaw.sort((a, b) => {
    const countDiff = b.caseIds.length - a.caseIds.length;
    if (countDiff !== 0) return countDiff;
    const lenDiff = a.trace.length - b.trace.length;
    if (lenDiff !== 0) return lenDiff;
    return compareStringArrays(a.trace, b.trace);
  });

  const variants: TraceVariant[] = [];
  const variantAllCaseIds = new Map<number, Set<string>>();

  for (let idx = 0; idx < sortedVariantsRaw.length; idx++) {
    const item = sortedVariantsRaw[idx];
    const variantId = idx + 1;
    const caseCount = item.caseIds.length;
    const percentage = totalCases > 0 ? (caseCount / totalCases) * 100.0 : 0;
    const avgDur =
      item.durations.length > 0 ? item.durations.reduce((a, b) => a + b, 0) / item.durations.length : 0;
    const sampleCaseIds = item.caseIds.slice(0, 10);

    variantAllCaseIds.set(variantId, new Set(item.caseIds));

    variants.push({
      id: variantId,
      activities: item.trace,
      case_count: caseCount,
      percentage,
      sample_case_ids: sampleCaseIds,
      avg_case_duration_seconds: avgDur,
      human_avg_case_duration: formatDuration(avgDur),
    });
  }

  // 4. Determine active cases based on `selectedVariant`
  let activeCaseIds: Set<string>;
  if (selectedVariant !== null && selectedVariant !== undefined) {
    const variantSet = variantAllCaseIds.get(selectedVariant);
    if (variantSet) {
      activeCaseIds = variantSet;
    } else {
      activeCaseIds = new Set(caseOrder);
    }
  } else {
    activeCaseIds = new Set(caseOrder);
  }

  // 5. Extract DFG nodes and transitions from active cases
  const nodeAbsFreq = new Map<string, number>();
  const nodeCaseSet = new Map<string, Set<string>>();
  const startActivities = new Set<string>();
  const endActivities = new Set<string>();
  const nodeResourceCounts = new Map<string, Map<string, number>>();
  const nodeAttrCounts = new Map<string, Map<string, Map<string, number>>>();
  const edgeDurations = new Map<string, { source: string; target: string; durations: number[] }>();
  const edgeCaseTimings = new Map<string, CaseTransitionTiming[]>();

  for (const caseId of caseOrder) {
    if (!activeCaseIds.has(caseId)) {
      continue;
    }
    const cEvents = caseEventsMap.get(caseId)!;
    if (cEvents.length === 0) {
      continue;
    }

    const firstAct = cEvents[0].activity;
    const lastAct = cEvents[cEvents.length - 1].activity;
    startActivities.add(firstAct);
    endActivities.add(lastAct);

    for (const ev of cEvents) {
      nodeAbsFreq.set(ev.activity, (nodeAbsFreq.get(ev.activity) || 0) + 1);
      if (!nodeCaseSet.has(ev.activity)) {
        nodeCaseSet.set(ev.activity, new Set());
      }
      nodeCaseSet.get(ev.activity)!.add(caseId);

      if (ev.attributes) {
        let aMap = nodeAttrCounts.get(ev.activity);
        if (!aMap) {
          aMap = new Map();
          nodeAttrCounts.set(ev.activity, aMap);
        }
        for (const [k, v] of Object.entries(ev.attributes)) {
          let vMap = aMap.get(k);
          if (!vMap) {
            vMap = new Map();
            aMap.set(k, vMap);
          }
          const vStr = String(v);
          vMap.set(vStr, (vMap.get(vStr) || 0) + 1);
        }
      }

      if (ev.resource) {
        let rMap = nodeResourceCounts.get(ev.activity);
        if (!rMap) {
          rMap = new Map();
          nodeResourceCounts.set(ev.activity, rMap);
        }
        const parts = ev.resource.split(/[,;/]/).map(p => p.trim()).filter(Boolean);
        for (const p of parts) {
          rMap.set(p, (rMap.get(p) || 0) + 1);
        }
      }
    }

    for (let i = 0; i < cEvents.length - 1; i++) {
      const src = cEvents[i];
      const tgt = cEvents[i + 1];
      const delta = Math.max(0, (tgt.timestamp.getTime() - src.timestamp.getTime()) / 1000.0);
      const edgeKey = `${src.activity}->${tgt.activity}`;

      let edgeItem = edgeDurations.get(edgeKey);
      if (!edgeItem) {
        edgeItem = { source: src.activity, target: tgt.activity, durations: [] };
        edgeDurations.set(edgeKey, edgeItem);
      }
      edgeItem.durations.push(delta);

      let timings = edgeCaseTimings.get(edgeKey);
      if (!timings) {
        timings = [];
        edgeCaseTimings.set(edgeKey, timings);
      }

      const combinedAttrs: Record<string, string | number> = {
        ...(src.attributes || {}),
        ...(tgt.attributes || {}),
      };

      timings.push({
        caseId,
        startTime: src.timestamp.toISOString(),
        endTime: tgt.timestamp.toISOString(),
        durationSeconds: delta,
        resource: tgt.resource || src.resource,
        attributes: Object.keys(combinedAttrs).length > 0 ? combinedAttrs : undefined,
      });
    }
  }

  // 6. Filter activities based on `activityPct`
  const candidateActivities = Array.from(nodeAbsFreq.keys());
  candidateActivities.sort((a, b) => {
    const freqDiff = (nodeAbsFreq.get(b) || 0) - (nodeAbsFreq.get(a) || 0);
    if (freqDiff !== 0) return freqDiff;
    return a.localeCompare(b);
  });

  const nAct = candidateActivities.length;
  const clampedActPct = Number.isFinite(activityPct) ? Math.min(1.0, Math.max(0.0, activityPct)) : 1.0;

  let keptActivities: Set<string>;
  if (smartSliders && variants.length > 0) {
    const happyPath = variants[0].activities;
    const hpSet = new Set(happyPath);
    const secondary = candidateActivities.filter(a => !hpSet.has(a));
    const keepSecCount = Math.min(secondary.length, Math.ceil(secondary.length * clampedActPct));
    keptActivities = new Set([...happyPath, ...secondary.slice(0, keepSecCount)]);
  } else {
    let keepActCount = nAct === 0 ? 0 : Math.ceil(nAct * clampedActPct);
    keepActCount = Math.min(nAct, Math.max(nAct > 0 ? 1 : 0, keepActCount));
    keptActivities = new Set(candidateActivities.slice(0, keepActCount));
  }

  const nodes: DfgNode[] = candidateActivities
    .filter(act => keptActivities.has(act))
    .map(act => ({
      id: act,
      label: act,
      absolute_frequency: nodeAbsFreq.get(act) || 0,
      case_frequency: nodeCaseSet.get(act)?.size || 0,
      is_start: startActivities.has(act),
      is_end: endActivities.has(act),
    }));

  // 7. Filter edges based on `pathPct` and `keptActivities`
  const validEdges: DfgEdge[] = [];
  for (const [edgeKey, { source, target, durations }] of edgeDurations.entries()) {
    if (keptActivities.has(source) && keptActivities.has(target)) {
      const freq = durations.length;
      const meanDur = durations.reduce((acc, d) => acc + d, 0) / freq;
      const medianDur = calculateMedian(durations);

      validEdges.push({
        id: edgeKey,
        source,
        target,
        frequency: freq,
        mean_duration_seconds: meanDur,
        median_duration_seconds: medianDur,
        human_mean_duration: formatDuration(meanDur),
        human_median_duration: formatDuration(medianDur),
      });
    }
  }

  validEdges.sort((a, b) => {
    const freqDiff = b.frequency - a.frequency;
    if (freqDiff !== 0) return freqDiff;
    return a.id.localeCompare(b.id);
  });

  let edges: DfgEdge[];
  if (smartSliders) {
    const hpForwardSet = new Set<string>();
    const posMap = new Map<string, number>();
    if (variants.length > 0) {
      const hp = variants[0].activities;
      for (let i = 0; i < hp.length; i++) {
        if (!posMap.has(hp[i])) posMap.set(hp[i], i);
        if (i + 1 < hp.length && hp[i] !== hp[i + 1]) {
          hpForwardSet.add(`${hp[i]}->${hp[i + 1]}`);
        }
      }
    }

    for (let p = 0; p < 5; p++) {
      for (const edge of validEdges) {
        const srcPos = posMap.get(edge.source);
        if (srcPos !== undefined && !posMap.has(edge.target)) {
          posMap.set(edge.target, srcPos + 0.5);
        }
        const tgtPos = posMap.get(edge.target);
        if (tgtPos !== undefined && !posMap.has(edge.source)) {
          posMap.set(edge.source, Math.max(0, tgtPos - 0.5));
        }
      }
    }

    const eHpForward: DfgEdge[] = [];
    const eForwardBranches: DfgEdge[] = [];
    const eRework: DfgEdge[] = [];

    for (const edge of validEdges) {
      if (hpForwardSet.has(edge.id)) {
        eHpForward.push(edge);
      } else {
        const srcPos = posMap.get(edge.source) ?? 999;
        const tgtPos = posMap.get(edge.target) ?? 999;
        if (edge.source === edge.target || srcPos >= tgtPos) {
          eRework.push(edge);
        } else {
          eForwardBranches.push(edge);
        }
      }
    }

    eForwardBranches.sort((a, b) => b.frequency - a.frequency || a.id.localeCompare(b.id));
    eRework.sort((a, b) => b.frequency - a.frequency || a.id.localeCompare(b.id));

    // 7a. Dominant Backbone Algorithm:
    // Ensure every visible activity retains its dominant inbound and outbound transitions so that
    // zero disconnected islands form at 0% Path.
    const dominantEdgeIds = new Set<string>();
    const dominantEdges: DfgEdge[] = [];

    const edgeComparator = (a: DfgEdge, b: DfgEdge): number => {
      // 1. Primary: Frequency descending (highest volume first)
      if (b.frequency !== a.frequency) {
        return b.frequency - a.frequency;
      }
      // 2. Tie-break: Least recursive path (forward transition > backward rework > self-loop)
      const aIsLoop = a.source === a.target;
      const bIsLoop = b.source === b.target;
      const aSrcPos = posMap.get(a.source) ?? 999;
      const aTgtPos = posMap.get(a.target) ?? 999;
      const bSrcPos = posMap.get(b.source) ?? 999;
      const bTgtPos = posMap.get(b.target) ?? 999;
      const aIsFwd = !aIsLoop && aSrcPos < aTgtPos;
      const bIsFwd = !bIsLoop && bSrcPos < bTgtPos;

      const aRecScore = aIsFwd ? 0 : (!aIsLoop ? 1 : 2);
      const bRecScore = bIsFwd ? 0 : (!bIsLoop ? 1 : 2);
      if (aRecScore !== bRecScore) {
        return aRecScore - bRecScore;
      }

      // 3. Tie-break: Faster lead time (lower median duration, then lower mean duration)
      if (a.median_duration_seconds !== b.median_duration_seconds) {
        return a.median_duration_seconds - b.median_duration_seconds;
      }
      if (a.mean_duration_seconds !== b.mean_duration_seconds) {
        return a.mean_duration_seconds - b.mean_duration_seconds;
      }

      // 4. Deterministic edge ID ascending
      return a.id.localeCompare(b.id);
    };

    for (const act of candidateActivities) {
      if (!keptActivities.has(act)) continue;

      const isStartNode = startActivities.has(act);
      const isEndNode = endActivities.has(act);
      const isPureStart = isStartNode && !isEndNode;
      const isPureEnd = isEndNode && !isStartNode;

      // Dominant Outbound Transition:
      // Mandatory for intermediate activities and pure start nodes; optional for pure end nodes.
      const candidateOut = validEdges.filter(
        (e) => e.source === act && keptActivities.has(e.target)
      );

      // Dominant Inbound Transition:
      // Mandatory for intermediate activities and pure end nodes; optional for pure start nodes.
      const candidateIn = validEdges.filter(
        (e) => e.target === act && keptActivities.has(e.source)
      );

      const needsOut = (!isPureEnd || candidateIn.length === 0) && candidateOut.length > 0;
      const needsIn = (!isPureStart || candidateOut.length === 0) && candidateIn.length > 0;

      if (needsOut) {
        candidateOut.sort(edgeComparator);
        const bestOut = candidateOut[0];
        if (!dominantEdgeIds.has(bestOut.id)) {
          dominantEdgeIds.add(bestOut.id);
          dominantEdges.push(bestOut);
        }
      }

      if (needsIn) {
        candidateIn.sort(edgeComparator);
        const bestIn = candidateIn[0];
        if (!dominantEdgeIds.has(bestIn.id)) {
          dominantEdgeIds.add(bestIn.id);
          dominantEdges.push(bestIn);
        }
      }
    }

    // Base edges comprise happy path forward edges plus dominant backbone edges
    const baseEdges = [...eHpForward];
    for (const dEdge of dominantEdges) {
      if (!baseEdges.some((e) => e.id === dEdge.id)) {
        baseEdges.push(dEdge);
      }
    }

    const baseEdgeIds = new Set(baseEdges.map((e) => e.id));
    const remainingForward = eForwardBranches.filter((e) => !baseEdgeIds.has(e.id));
    const remainingRework = eRework.filter((e) => !baseEdgeIds.has(e.id));

    const clampedPath = Number.isFinite(pathPct) ? Math.min(1.0, Math.max(0.0, pathPct)) : 1.0;
    const keptE = [...baseEdges];
    if (clampedPath <= 0.5) {
      const alpha = clampedPath / 0.5;
      const kForward = Math.min(remainingForward.length, Math.round(remainingForward.length * alpha));
      keptE.push(...remainingForward.slice(0, kForward));
    } else {
      keptE.push(...remainingForward);
      const beta = (clampedPath - 0.5) / 0.5;
      const kRework = Math.min(remainingRework.length, Math.round(remainingRework.length * beta));
      keptE.push(...remainingRework.slice(0, kRework));
    }
    edges = keptE;
  } else {
    const clampedPathPct = Number.isFinite(pathPct) ? Math.min(1.0, Math.max(0.0, pathPct)) : 1.0;
    let keepEdgeCount = Math.round(validEdges.length * clampedPathPct);
    if (clampedPathPct > 0.0 && keepEdgeCount === 0 && validEdges.length > 0) {
      keepEdgeCount = 1;
    }
    keepEdgeCount = Math.min(validEdges.length, keepEdgeCount);
    edges = validEdges.slice(0, keepEdgeCount);
  }

  // 8. Compute Edge Details
  const maxMedianDur = Math.max(1.0, ...edges.map(e => e.median_duration_seconds));
  const edgeDetails: EdgeDetailMetrics[] = edges.map(edge => {
    const timings = edgeCaseTimings.get(edge.id) || [];
    const uniqueCases = new Set(timings.map(t => t.caseId)).size;
    const casePct = totalCases > 0 ? (uniqueCases / totalCases) * 100 : 0;
    const durations = timings.map(t => t.durationSeconds);
    const minDur = durations.length > 0 ? Math.min(...durations) : 0;
    const maxDur = durations.length > 0 ? Math.max(...durations) : 0;

    const ratio = edge.median_duration_seconds / maxMedianDur;
    const severity: 'normal' | 'moderate' | 'bottleneck' =
      ratio < 0.33 ? 'normal' : ratio < 0.66 ? 'moderate' : 'bottleneck';

    const attrValCounts = new Map<string, Map<string, number>>();
    for (const t of timings) {
      if (t.attributes) {
        for (const [k, v] of Object.entries(t.attributes)) {
          let vMap = attrValCounts.get(k);
          if (!vMap) {
            vMap = new Map();
            attrValCounts.set(k, vMap);
          }
          const vStr = String(v);
          vMap.set(vStr, (vMap.get(vStr) || 0) + 1);
        }
      }
    }

    let edgeAttrs: AttributeDistribution[] | undefined = undefined;
    if (attrValCounts.size > 0) {
      edgeAttrs = [];
      const keys = Array.from(attrValCounts.keys()).sort();
      for (const k of keys) {
        const vMap = attrValCounts.get(k)!;
        const dist = Array.from(vMap.entries()).map(([val, count]) => ({
          value: val,
          count,
          percentage: timings.length > 0 ? (count / timings.length) * 100 : 0,
        })).sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
        edgeAttrs.push({
          name: k,
          key: k,
          uniqueCount: dist.length,
          distribution: dist,
        });
      }
    }

    return {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      totalCalls: edge.frequency,
      caseCount: uniqueCases,
      casePct,
      medianDurationSeconds: edge.median_duration_seconds,
      meanDurationSeconds: edge.mean_duration_seconds,
      minDurationSeconds: minDur,
      maxDurationSeconds: maxDur,
      humanMedianDuration: edge.human_median_duration,
      humanMeanDuration: edge.human_mean_duration,
      humanMinDuration: formatDuration(minDur),
      humanMaxDuration: formatDuration(maxDur),
      severity,
      cases: timings,
      attributes: edgeAttrs,
    };
  });

  // 9. Compute Node Details
  const edgeIdSet = new Set(edges.map(e => e.id));
  const nodeDetails: NodeDetailMetrics[] = nodes.map(node => {
    let inDegree = 0;
    let outDegree = 0;
    const preds = new Set<string>();
    const succs = new Set<string>();

    for (const edge of edges) {
      if (edge.target === node.id) {
        inDegree++;
        preds.add(edge.source);
      }
      if (edge.source === node.id) {
        outDegree++;
        succs.add(edge.target);
      }
    }

    const sortedPreds = Array.from(preds).sort((a, b) => a.localeCompare(b));
    const sortedSuccs = Array.from(succs).sort((a, b) => a.localeCompare(b));
    const caseIds = Array.from(nodeCaseSet.get(node.id) || []).sort((a, b) => a.localeCompare(b));
    const caseCount = caseIds.length;
    const casePct = totalCases > 0 ? (caseCount / totalCases) * 100 : 0;

    const resMap = nodeResourceCounts.get(node.id);
    const resources = resMap
      ? Array.from(resMap.entries())
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
      : [];

    let nodeAttrs: AttributeDistribution[] | undefined = undefined;
    const aMap = nodeAttrCounts.get(node.id);
    if (aMap && aMap.size > 0) {
      nodeAttrs = [];
      const keys = Array.from(aMap.keys()).sort();
      const totalNodeEvents = node.absolute_frequency;
      for (const k of keys) {
        const vMap = aMap.get(k)!;
        const dist = Array.from(vMap.entries()).map(([val, count]) => ({
          value: val,
          count,
          percentage: totalNodeEvents > 0 ? (count / totalNodeEvents) * 100 : 0,
        })).sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
        nodeAttrs.push({
          name: k,
          key: k,
          uniqueCount: dist.length,
          distribution: dist,
        });
      }
    }

    return {
      id: node.id,
      label: node.label,
      absoluteFrequency: node.absolute_frequency,
      caseCount,
      casePct,
      inDegree,
      outDegree,
      predecessors: sortedPreds,
      successors: sortedSuccs,
      resources,
      caseIds,
      attributes: nodeAttrs,
    };
  });

  // 10. Compute Simulation Tokens
  const simulationTokens: SimulationToken[] = [];
  for (const caseId of caseOrder) {
    if (!activeCaseIds.has(caseId)) continue;
    const cEvents = caseEventsMap.get(caseId)!;
    for (let i = 0; i < cEvents.length - 1; i++) {
      const src = cEvents[i];
      const tgt = cEvents[i + 1];
      const edgeKey = `${src.activity}->${tgt.activity}`;
      if (edgeIdSet.has(edgeKey)) {
        const startTimestamp = Math.floor(src.timestamp.getTime() / 1000);
        const endTimestamp = Math.floor(tgt.timestamp.getTime() / 1000);
        const durationSeconds = Math.max(0, (tgt.timestamp.getTime() - src.timestamp.getTime()) / 1000);
        simulationTokens.push({
          caseId,
          sourceNode: src.activity,
          targetNode: tgt.activity,
          startTimestamp,
          endTimestamp,
          durationSeconds,
        });
      }
    }
  }

  simulationTokens.sort((a, b) => {
    const startDiff = a.startTimestamp - b.startTimestamp;
    if (startDiff !== 0) return startDiff;
    const endDiff = a.endTimestamp - b.endTimestamp;
    if (endDiff !== 0) return endDiff;
    return a.caseId.localeCompare(b.caseId);
  });

  return {
    summary,
    nodes,
    edges,
    variants,
    edgeDetails,
    nodeDetails,
    simulationTokens,
    filterCriteria,
    edge_details: edgeDetails,
    node_details: nodeDetails,
    simulation_tokens: simulationTokens,
    filter_criteria: filterCriteria,
  };
}

function normalizeModelResult(res: ProcessModelResult): ProcessModelResult {
  if (res.edgeDetails && !res.edge_details) res.edge_details = res.edgeDetails;
  if (res.edge_details && !res.edgeDetails) res.edgeDetails = res.edge_details;
  if (res.nodeDetails && !res.node_details) res.node_details = res.nodeDetails;
  if (res.node_details && !res.nodeDetails) res.nodeDetails = res.node_details;
  if (res.simulationTokens && !res.simulation_tokens) res.simulation_tokens = res.simulationTokens;
  if (res.simulation_tokens && !res.simulationTokens) res.simulationTokens = res.simulation_tokens;
  if (res.filterCriteria && !res.filter_criteria) res.filter_criteria = res.filterCriteria;
  if (res.filter_criteria && !res.filterCriteria) res.filterCriteria = res.filter_criteria;
  return res;
}

/**
 * Loads the loan application sample dataset.
 * In Tauri: invokes 'load_sample_dataset'.
 * In Browser: fetches '/loan_application.csv' or uses embedded default dataset and parses genuinely.
 */
export async function loadSampleDataset(params?: Partial<FilterParams>): Promise<ProcessModelResult> {
  const filterParams: FilterParams = {
    activityPct: params?.activityPct ?? 1.0,
    pathPct: params?.pathPct ?? 1.0,
    selectedVariant: params?.selectedVariant ?? null,
    filterCriteria: params?.filterCriteria,
    smartSliders: params?.smartSliders ?? false,
  };

  if (isTauriEnvironment()) {
    try {
      const res = await invoke<ProcessModelResult>('load_sample_dataset', {
        activityPct: filterParams.activityPct,
        pathPct: filterParams.pathPct,
        selectedVariant: filterParams.selectedVariant,
        filterCriteria: filterParams.filterCriteria,
      });
      return normalizeModelResult(res);
    } catch (err) {
      console.warn('Tauri invoke load_sample_dataset failed, falling back to browser engine:', err);
    }
  }

  let csvContent = DEFAULT_SAMPLE_CSV;
  if (typeof fetch === 'function') {
    try {
      const response = await fetch('/loan_application.csv');
      if (response.ok) {
        csvContent = await response.text();
      }
    } catch {
      // In offline / restricted sandbox environments, use DEFAULT_SAMPLE_CSV
    }
  }

  return parseAndComputeDfg({
    csvContent,
    caseCol: 'case_id',
    activityCol: 'activity',
    timeCol: 'timestamp',
    resourceCol: 'resource',
    additionalCols: ['loan_amount'],
    ...filterParams,
  });
}

/**
 * Parses user CSV and computes the Directly-Follows Graph.
 * In Tauri: invokes 'parse_and_compute_dfg'.
 * In Browser: genuinely parses CSV, sorts chronologically, and computes DFG with statistics.
 */
export async function parseAndComputeDfg(params: ParseCsvParams): Promise<ProcessModelResult> {
  if (isTauriEnvironment()) {
    try {
      const res = await invoke<ProcessModelResult>('parse_and_compute_dfg', {
        csvContent: params.csvContent,
        caseCol: params.caseCol,
        activityCol: params.activityCol,
        timeCol: params.timeCol,
        resourceCol: params.resourceCol,
        activityPct: params.activityPct,
        pathPct: params.pathPct,
        selectedVariant: params.selectedVariant,
        filterCriteria: params.filterCriteria,
      });
      return normalizeModelResult(res);
    } catch (err) {
      console.warn('Tauri invoke parse_and_compute_dfg failed, falling back to browser engine:', err);
    }
  }

  let events = parseCsvToEvents(
    params.csvContent,
    params.caseCol,
    params.activityCol,
    params.timeCol,
    params.resourceCol,
    params.additionalCols
  );
  if (params.filterCriteria) {
    events = sliceEventLog(events, params.filterCriteria);
  }
  const res = buildProcessModel(
    events,
    params.activityPct,
    params.pathPct,
    params.selectedVariant,
    params.smartSliders ?? false,
    params.filterCriteria
  );
  return normalizeModelResult(res);
}

export interface EvaluateConformanceParams {
  csvContent?: string;
  caseCol?: string;
  activityCol?: string;
  timeCol?: string;
  events?: EventRecord[];
  rules: ConformanceRule[];
  filterCriteria?: FilterCriteria;
  whitelistedExceptions?: import('../types/conformance').WhitelistedException[];
}

/**
 * Normalizes ConformanceAuditResult ensuring both property variations are populated.
 */
export function normalizeConformanceResult(res: ConformanceAuditResult): ConformanceAuditResult {
  if (res.overallFitness !== undefined && res.overallFitnessScore === undefined) {
    res.overallFitnessScore = Math.round(res.overallFitness * 1000) / 10;
  }
  if (res.overallFitnessScore !== undefined && res.overallFitness === undefined) {
    res.overallFitness = res.overallFitnessScore / 100.0;
  }
  if (res.compliantCases !== undefined && res.compliantCasesCount === undefined) {
    res.compliantCasesCount = res.compliantCases;
  }
  if (res.compliantCasesCount !== undefined && res.compliantCases === undefined) {
    res.compliantCases = res.compliantCasesCount;
  }
  if (res.nonCompliantCases !== undefined && res.nonCompliantCasesCount === undefined) {
    res.nonCompliantCasesCount = res.nonCompliantCases;
  }
  if (res.nonCompliantCasesCount !== undefined && res.nonCompliantCases === undefined) {
    res.nonCompliantCases = res.nonCompliantCasesCount;
  }
  if (res.totalViolations !== undefined && res.totalViolationsCount === undefined) {
    res.totalViolationsCount = res.totalViolations;
  }
  if (res.totalViolationsCount !== undefined && res.totalViolations === undefined) {
    res.totalViolations = res.totalViolationsCount;
  }
  if (res.ruleResults && !res.ruleEvaluations) {
    res.ruleEvaluations = res.ruleResults;
  }
  if (res.ruleEvaluations && !res.ruleResults) {
    res.ruleResults = res.ruleEvaluations;
  }
  if (res.caseAuditRecords && !res.caseRecords) {
    res.caseRecords = res.caseAuditRecords;
  }
  if (res.caseRecords && !res.caseAuditRecords) {
    res.caseAuditRecords = res.caseRecords;
  }
  return res;
}

/**
 * Evaluates business rule conformance across event logs.
 * Supports dual invocation signature:
 * 1. evaluateConformance(params: EvaluateConformanceParams)
 * 2. evaluateConformance(events: EventRecord[], rules: ConformanceRule[])
 */
export async function evaluateConformance(
  paramsOrEvents: EvaluateConformanceParams | EventRecord[],
  maybeRules?: ConformanceRule[],
  config?: Partial<EvaluateConformanceParams>,
  maybeWhitelistedExceptions?: import('../types/conformance').WhitelistedException[]
): Promise<ConformanceAuditResult> {
  // 1. Resolve arguments into unified EvaluateConformanceParams
  let params: EvaluateConformanceParams;
  if (Array.isArray(paramsOrEvents)) {
    params = {
      events: paramsOrEvents,
      rules: maybeRules || [],
      ...config,
      whitelistedExceptions: maybeWhitelistedExceptions || config?.whitelistedExceptions,
    };
  } else {
    params = paramsOrEvents;
  }

  // 2. Desktop Tauri Runtime execution
  if (isTauriEnvironment() && (params.csvContent !== undefined || !params.events)) {
    try {
      const res = await invoke<ConformanceAuditResult>('evaluate_conformance', {
        csvContent: params.csvContent ?? '',
        caseCol: params.caseCol ?? 'case_id',
        activityCol: params.activityCol ?? 'activity',
        timeCol: params.timeCol ?? 'timestamp',
        rules: params.rules,
        filterCriteria: params.filterCriteria,
        whitelistedExceptions: params.whitelistedExceptions,
      });
      return normalizeConformanceResult(res);
    } catch (err) {
      console.warn('Tauri invoke evaluate_conformance failed, falling back to browser engine:', err);
    }
  }

  // 3. Browser / Node.js test harness fallback
  let events: EventRecord[];
  if (params.events) {
    events = params.events;
  } else {
    const csvContent = params.csvContent ?? DEFAULT_SAMPLE_CSV;
    const caseCol = params.caseCol ?? 'case_id';
    const activityCol = params.activityCol ?? 'activity';
    const timeCol = params.timeCol ?? 'timestamp';
    events = parseCsvToEvents(csvContent, caseCol, activityCol, timeCol);
  }

  if (params.filterCriteria) {
    events = sliceEventLog(events, params.filterCriteria);
  }

  const result = evaluateConformanceFallback(events, params.rules, params.whitelistedExceptions);
  return normalizeConformanceResult(result);
}

