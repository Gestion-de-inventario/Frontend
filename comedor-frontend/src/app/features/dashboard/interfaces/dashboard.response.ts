export interface ProductoRotacion {
  nombre: string;
  unidad: string;
  totalMovido: number;
}

export interface ResumenMensual {
  fecha: string;
  ingresosDiarios: number;
  egresosDiarios: number;
  netoDiario: number;
}

export interface DashboardResponse {
  topProductos: ProductoRotacion[];
  totalIngresos: number;
  totalEgresos: number;
  balanceNeto: number;
  resumenMensual: ResumenMensual[];
}

export interface TopBeneficiaryResponse {
  beneficiaryId: number;
  dni: string;
  name: string;
  lastname: string;
  totalMenus: number;
}

export interface YearlyFinancialResponse {
  month: number; // 1 al 12
  monthName: string; // "Ene", "Feb", etc.
  income: number;
  expense: number;
  balance: number;
}

export interface WeeklySoldMenusResponse {
  dayName: string; // "Lunes", "Martes", etc.
  date: string; // "yyyy-MM-dd"
  menusSold: number;
}

export interface G2MultiLinePoint {
  monthName: string;
  type: 'Ingresos' | 'Egresos' | 'Balance Neto';
  value: number;
}
