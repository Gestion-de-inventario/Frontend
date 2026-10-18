import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment'; // Ajusta la ruta a tu env
import { API_ENDPOINTS } from 'src/app/core/constants/api-endpoints'; // Ajusta la ruta
import {
  DashboardResponse,
  TopBeneficiaryResponse,
  WeeklySoldMenusResponse,
  YearlyFinancialResponse,
} from '../interfaces/dashboard.response';
import { ProductResponse } from '@features/products/interfaces/product.response';

@Injectable({
  providedIn: 'root',
})
export class DashboardApiService {
  private readonly baseUrl = `${environment.apiUrl}`;

  constructor(private http: HttpClient) {}

  getDashboardData(anio?: number, mes?: number): Observable<DashboardResponse> {
    let params = new HttpParams();

    if (anio) {
      params = params.set('anio', anio.toString());
    }
    if (mes) {
      params = params.set('mes', mes.toString());
    }
    return this.http.get<DashboardResponse>(
      `${this.baseUrl}${API_ENDPOINTS.DASHBOARD.GET_SUMMARY}`,
      { params },
    );
  }

  getTopHighStock(): Observable<ProductResponse[]> {
    return this.http.get<ProductResponse[]>(
      `${this.baseUrl}${API_ENDPOINTS.DASHBOARD.GET_TOP_HIGH_STOCK}`,
    );
  }

  getTopLowStock(): Observable<ProductResponse[]> {
    return this.http.get<ProductResponse[]>(
      `${this.baseUrl}${API_ENDPOINTS.DASHBOARD.GET_TOP_LOW_STOCK}`,
    );
  }

  getTopConsumers(startDate?: string, endDate?: string): Observable<TopBeneficiaryResponse[]> {
    let params = new HttpParams();
    if (startDate) params = params.set('startDate', startDate);
    if (endDate) params = params.set('endDate', endDate);
    return this.http.get<TopBeneficiaryResponse[]>(
      `${this.baseUrl}${API_ENDPOINTS.DASHBOARD.GET_TOP_CONSUMERS}`,
      { params },
    );
  }

  getYearlyFinancial(year: number): Observable<YearlyFinancialResponse[]> {
    const params = new HttpParams().set('year', year);
    return this.http.get<YearlyFinancialResponse[]>(
      `${this.baseUrl}${API_ENDPOINTS.DASHBOARD.GET_YEARLY_FINANCIAL}`,
      { params },
    );
  }

  getWeeklySales(date: string): Observable<WeeklySoldMenusResponse[]> {
    const params = new HttpParams().set('date', date);
    return this.http.get<WeeklySoldMenusResponse[]>(
      `${this.baseUrl}${API_ENDPOINTS.DASHBOARD.GET_WEEKLY_SOLD_MENUS}`,
      { params },
    );
  }
}
