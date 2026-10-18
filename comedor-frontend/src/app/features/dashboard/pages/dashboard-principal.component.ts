import {
  Component,
  computed,
  ElementRef,
  inject,
  OnDestroy,
  OnInit,
  signal,
  ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { Line } from '@antv/g2plot';

import { AuthStateService } from '@core/auth/services/auth-state.service';
import { DashboardApiService } from '../services/dashboard-api.service';
import { DashboardStateService } from '../services/dashboard-state.service';
import { DashboardCardsFragmentComponent } from '../fragments/dashboard-cards-fragment/dashboard-cards-fragment.component';
import { DashboardChartFragmentComponent } from '../fragments/dashboard-chart-fragment/dashboard-chart-fragment.component';
import { DashboardFinancialFragmentComponent } from '../fragments/dashboard-financial-fragment/dashboard-financial-fragment.component';
import {
  TopBeneficiaryResponse,
  YearlyFinancialResponse,
  WeeklySoldMenusResponse,
  G2MultiLinePoint,
} from '../interfaces/dashboard.response';
import { ProductResponse } from '@features/products/interfaces/product.response';
@Component({
  selector: 'app-dashboard-principal',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    DashboardCardsFragmentComponent,
    DashboardChartFragmentComponent,
    DashboardFinancialFragmentComponent,
  ],
  templateUrl: './dashboard-principal.component.html',
  styleUrl: './dashboard-principal.component.scss',
})
export class DashboardPrincipalComponent implements OnInit, OnDestroy {
  readonly authState = inject(AuthStateService);
  readonly dashboardApi = inject(DashboardApiService);
  readonly dashboardState = inject(DashboardStateService);

  readonly canView = this.authState.hasPermission('DASHBOARD_VIEW');

  readonly periodoActual = signal<string>('Mes actual');

  @ViewChild('weekPickerInput') weekPickerInput?: ElementRef<HTMLInputElement>;

  private chartContainerEl?: HTMLElement;
  @ViewChild('yearlyChartContainer')
  set yearlyChartContainer(ref: ElementRef<HTMLDivElement> | undefined) {
    if (ref && ref.nativeElement !== this.chartContainerEl) {
      this.chartContainerEl = ref.nativeElement;
      this.initG2PlotChart(this.chartContainerEl);
    }
  }

  private g2LineChart: Line | null = null;

  // --- CA 4 y CA 5: Productos con menos y más stock ---
  readonly lowStockProducts = signal<ProductResponse[]>([]);
  readonly highStockProducts = signal<ProductResponse[]>([]);

  // --- CA 6: Gráfico Anual con Selector de Año Perpetuo ---
  readonly minAllowedYear = 2026;
  readonly maxAllowedYear = 2100;
  readonly currentSystemYear = new Date().getFullYear();
  readonly selectedChartYear = signal<number>(
    Math.max(this.minAllowedYear, Math.min(this.maxAllowedYear, this.currentSystemYear)),
  );
  readonly yearPickerOpen = signal<boolean>(false);
  readonly yearPickerBase = signal<number>(
    Math.max(this.minAllowedYear, this.selectedChartYear() - 4),
  );
  readonly yearlyFinancialData = signal<YearlyFinancialResponse[]>([]);

  // Grilla dinámica de 9 años limitada estrictamente entre 2026 y 2100
  readonly yearGridList = computed(() => {
    const start = this.yearPickerBase();
    const years: number[] = [];
    for (let i = 0; i < 9; i++) {
      const y = start + i;
      if (y <= this.maxAllowedYear) {
        years.push(y);
      }
    }
    return years;
  });

  // --- Métodos para el Selector de Año Personalizado ---

  stepChartYear(delta: number): void {
    this.selectedChartYear.update((current) => {
      const next = current + delta;
      if (next >= this.minAllowedYear && next <= this.maxAllowedYear) {
        this.loadYearlyFinancial();
        return next;
      }
      return current; // Bloquea si intenta salir del rango permitido
    });
  }

  toggleYearPicker(): void {
    if (!this.yearPickerOpen()) {
      const centeredBase = Math.max(this.minAllowedYear, this.selectedChartYear() - 4);
      this.yearPickerBase.set(centeredBase);
    }
    this.yearPickerOpen.update((open) => !open);
  }

  shiftYearGrid(delta: number): void {
    this.yearPickerBase.update((base) => {
      const nextBase = base + delta;
      // Evitamos que la base se mueva a un bloque totalmente fuera de rango
      if (nextBase >= this.minAllowedYear && nextBase <= this.maxAllowedYear) {
        return nextBase;
      }
      return base;
    });
  }

  selectYearFromGrid(year: number): void {
    if (year >= this.minAllowedYear && year <= this.maxAllowedYear) {
      this.selectedChartYear.set(year);
      this.yearPickerOpen.set(false);
      this.loadYearlyFinancial();
    }
  }

  // --- CA 7: Top 5 Beneficiarios con rango de fechas ---
  readonly consumerStartDate = signal<string>(this.getFirstDayOfMonthIso());
  readonly consumerEndDate = signal<string>(this.toIsoDate(new Date()));
  readonly topConsumers = signal<TopBeneficiaryResponse[]>([]);
  readonly loadingConsumers = signal<boolean>(false);

  onStartDateChange(newStart: string): void {
    this.consumerStartDate.set(newStart);
    // Si por teclado puso una fecha mayor a la de fin, ajustamos la de fin automáticamente
    if (this.consumerEndDate() && newStart > this.consumerEndDate()) {
      this.consumerEndDate.set(newStart);
    }
    this.loadTopConsumers();
  }

  onEndDateChange(newEnd: string): void {
    this.consumerEndDate.set(newEnd);
    // Si por teclado puso una fecha menor a la de inicio, ajustamos la de inicio automáticamente
    if (this.consumerStartDate() && newEnd < this.consumerStartDate()) {
      this.consumerStartDate.set(newEnd);
    }
    this.loadTopConsumers();
  }

  // --- CA 8: Menús vendidos por semana (Lunes a Viernes) ---
  readonly weeklyRefDate = signal<string>(this.toIsoDate(new Date()));
  readonly weeklySales = signal<WeeklySoldMenusResponse[]>([]);
  readonly loadingWeekly = signal<boolean>(false);

  // Escala automática para la altura de las barras semanales
  readonly maxWeeklySold = computed(() => {
    const list = this.weeklySales();
    if (!list.length) return 10;
    const maxVal = Math.max(...list.map((d) => d.menusSold));
    return maxVal > 0 ? Math.ceil(maxVal * 1.15) : 10;
  });

  // Etiqueta del botón central (ej. "12 Oct - 16 Oct 2026")
  readonly weekRangeLabel = computed(() => {
    const list = this.weeklySales();
    if (list.length >= 5) {
      const start = this.formatShortDayMonth(list[0].date);
      const end = this.formatShortDayMonth(list[4].date);
      const year = list[4].date.split('-')[0];
      return `${start} - ${end} ${year}`;
    }
    return this.weeklyRefDate();
  });

  ngOnInit(): void {
    if (this.canView) {
      this.loadAllDashboardMetrics();
    }
  }

  ngOnDestroy(): void {
    if (this.g2LineChart) {
      this.g2LineChart.destroy();
      this.g2LineChart = null;
    }
  }

  loadAllDashboardMetrics(): void {
    this.loadDashboardData();
    this.loadStockTables();
    this.loadYearlyFinancial();
    this.loadWeeklySales();
    this.loadTopConsumers();
  }

  loadDashboardData(anio?: number, mes?: number): void {
    this.dashboardState.setLoading(true);
    this.dashboardState.setError('');

    this.dashboardApi
      .getDashboardData(anio, mes)
      .pipe(finalize(() => this.dashboardState.setLoading(false)))
      .subscribe({
        next: (data) => {
          this.dashboardState.setDashboardData(data);
        },
        error: (err) => {
          console.error('Error cargando el dashboard', err);
          this.dashboardState.setError(
            'No se pudo cargar la información del dashboard. Verifica tu conexión e inténtalo nuevamente.',
          );
        },
      });
  }

  loadStockTables(): void {
    this.dashboardApi.getTopLowStock().subscribe({
      next: (res) => this.lowStockProducts.set(res),
      error: (err) => console.error('Error cargando bajo stock', err),
    });

    this.dashboardApi.getTopHighStock().subscribe({
      next: (res) => this.highStockProducts.set(res),
      error: (err) => console.error('Error cargando alto stock', err),
    });
  }

  loadYearlyFinancial(): void {
    this.dashboardApi.getYearlyFinancial(this.selectedChartYear()).subscribe({
      next: (res) => {
        this.yearlyFinancialData.set(res);
        this.renderG2ChartData(res);
      },
      error: (err) => console.error('Error cargando resumen anual', err),
    });
  }

  loadWeeklySales(): void {
    this.loadingWeekly.set(true);
    this.dashboardApi
      .getWeeklySales(this.weeklyRefDate())
      .pipe(finalize(() => this.loadingWeekly.set(false)))
      .subscribe({
        next: (res) => this.weeklySales.set(res),
        error: (err) => console.error('Error cargando ventas semanales', err),
      });
  }

  loadTopConsumers(): void {
    if (!this.consumerStartDate() || !this.consumerEndDate()) return;
    this.loadingConsumers.set(true);
    this.dashboardApi
      .getTopConsumers(this.consumerStartDate(), this.consumerEndDate())
      .pipe(finalize(() => this.loadingConsumers.set(false)))
      .subscribe({
        next: (res) => this.topConsumers.set(res),
        error: (err) => console.error('Error cargando top beneficiarios', err),
      });
  }

  retryLoad(): void {
    this.loadAllDashboardMetrics();
  }
  // --- Configuración idéntica a tu ejemplo de G2Plot ---

  private initG2PlotChart(container: HTMLElement): void {
    if (this.g2LineChart) {
      this.g2LineChart.destroy();
    }

    this.g2LineChart = new Line(container, {
      data: [],
      xField: 'monthName',
      yField: 'value',
      seriesField: 'type',
      height: 380,
      autoFit: true,
      smooth: true, // Curvas suaves como en tu imagen de ejemplo
      color: ['#5ad8a6', '#5b8ff9', '#f6bd16'], // Ingresos (Verde), Egresos (Azul), Balance (Ámbar)
      lineStyle: {
        lineWidth: 2.5,
      },
      point: {
        size: 5,
        shape: 'circle',
        style: {
          lineWidth: 1.5,
          stroke: '#ffffff',
        },
      },
      legend: {
        position: 'top',
      },
      yAxis: {
        label: {
          formatter: (val: string) => `S/ ${val}`,
        },
      },
      tooltip: {
        showMarkers: true,
        shared: true,
        formatter: (datum) => ({
          name: datum['type'],
          value: `S/ ${Number(datum['value']).toFixed(2)}`,
        }),
      },
    });

    this.g2LineChart.render();

    // Si los datos llegaron antes de que el div se pintara, actualizamos de inmediato
    if (this.yearlyFinancialData().length > 0) {
      this.renderG2ChartData(this.yearlyFinancialData());
    }
  }

  private renderG2ChartData(items: YearlyFinancialResponse[]): void {
    if (!this.g2LineChart) return;

    const fullMonths = [
      'Enero',
      'Febrero',
      'Marzo',
      'Abril',
      'Mayo',
      'Junio',
      'Julio',
      'Agosto',
      'Septiembre',
      'Octubre',
      'Noviembre',
      'Diciembre',
    ];

    const chartPoints: G2MultiLinePoint[] = [];

    for (const item of items) {
      const monthLabel = fullMonths[item.month - 1] || item.monthName;

      chartPoints.push({
        monthName: monthLabel,
        type: 'Ingresos',
        value: Number(item.income),
      });
      chartPoints.push({
        monthName: monthLabel,
        type: 'Egresos',
        value: Number(item.expense),
      });
      chartPoints.push({
        monthName: monthLabel,
        type: 'Balance Neto',
        value: Number(item.balance),
      });
    }

    this.g2LineChart.changeData(chartPoints);
  }

  // --- Interacciones del Usuario ---

  onYearChange(yearValue: number): void {
    this.selectedChartYear.set(Number(yearValue));
    this.loadYearlyFinancial();
  }

  changeWeek(offsetDays: number): void {
    const current = new Date(this.weeklyRefDate() + 'T00:00:00');
    current.setDate(current.getDate() + offsetDays);
    this.weeklyRefDate.set(this.toIsoDate(current));
    this.loadWeeklySales();
  }

  openWeekCalendar(): void {
    const inputEl = this.weekPickerInput?.nativeElement;
    if (!inputEl) return;
    if (typeof inputEl.showPicker === 'function') {
      inputEl.showPicker();
    } else {
      inputEl.focus();
      inputEl.click();
    }
  }

  onWeekDatePicked(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.value) {
      this.weeklyRefDate.set(input.value);
      this.loadWeeklySales();
    }
  }

  getBarHeight(menusSold: number): number {
    const max = this.maxWeeklySold();
    if (menusSold <= 0) return 4;
    return Math.max(Math.round((menusSold / max) * 100), 8);
  }

  // --- Helpers de Fecha ---

  private getFirstDayOfMonthIso(): string {
    const now = new Date();
    return this.toIsoDate(new Date(now.getFullYear(), now.getMonth(), 1));
  }

  private toIsoDate(d: Date): string {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private formatShortDayMonth(iso: string): string {
    const parts = iso.split('-');
    if (parts.length !== 3) return iso;
    const shortMonths = [
      'Ene',
      'Feb',
      'Mar',
      'Abr',
      'May',
      'Jun',
      'Jul',
      'Ago',
      'Sep',
      'Oct',
      'Nov',
      'Dic',
    ];
    const mIdx = parseInt(parts[1], 10) - 1;
    return `${parts[2]} ${shortMonths[mIdx]}`;
  }
}
