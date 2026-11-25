/**
 * Embedded sample datasets matching `public/loan_application.csv` and `public/pizza_orders.csv`.
 * Ensures 100% functionality and test compatibility in offline or node test environments.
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
