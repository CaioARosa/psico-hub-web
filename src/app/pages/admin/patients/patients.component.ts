import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucidePlus, lucideSearch, lucideUsers, lucideX } from '@ng-icons/lucide';

import { ZardAlertComponent } from '@/shared/components/alert';
import { ZardBadgeComponent } from '@/shared/components/badge';
import { ZardButtonComponent } from '@/shared/components/button';
import { ZardCardImports } from '@/shared/components/card';
import { ZardCheckboxComponent } from '@/shared/components/checkbox';
import { ZardEmptyComponent } from '@/shared/components/empty';
import { ZardInputComponent } from '@/shared/components/input';
import { ZardSkeletonComponent } from '@/shared/components/skeleton';
import { PatientsService } from '../data/patients.service';
import { formatCents } from '../domain/money';
import type { Agreement, Patient } from '../domain/models';
import { matchesSearch } from '../domain/text';
import { prefersReducedMotion } from '../motion/reduced-motion';
import { PatientFormComponent } from './patient-form.component';

type FormState = { mode: 'closed' } | { mode: 'create' } | { mode: 'edit'; patient: Patient };

export function agreementSummary(agreement: Agreement): string {
  const amount = formatCents(agreement.amount);
  return agreement.type === 'per_session' ? `${amount} por sessão` : `Pacote mensal ${amount}`;
}

@Component({
  selector: 'app-admin-patients',
  standalone: true,
  imports: [
    NgIcon,
    ZardButtonComponent,
    ZardBadgeComponent,
    ZardAlertComponent,
    ZardCheckboxComponent,
    ZardInputComponent,
    ZardSkeletonComponent,
    ZardEmptyComponent,
    PatientFormComponent,
    ...ZardCardImports,
  ],
  viewProviders: [provideIcons({ lucidePlus, lucideSearch, lucideUsers, lucideX })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="space-y-6">
      <header class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="font-display text-3xl text-foreground tracking-tight">Pacientes</h1>
          <p class="text-xs text-muted-foreground mt-0.5">Cadastro e acordos de atendimento.</p>
        </div>
        <button
          z-button
          type="button"
          [zDisabled]="form().mode === 'create'"
          (click)="openCreate()"
          class="admin-plus-hover h-10 rounded-xl px-4"
        >
          <ng-icon name="lucidePlus" class="size-4" />
          Novo paciente
        </button>
      </header>

      @if (form(); as current) {
        @if (current.mode !== 'closed') {
          <div #formHost class="admin-form-in">
            @if (current.mode === 'create') {
              <app-patient-form [onFailed]="reportFailure" (saved)="onSaved()" (cancelled)="closeForm()" />
            } @else if (current.mode === 'edit') {
              @for (p of [current.patient]; track p.id) {
                <app-patient-form [patient]="p" [onFailed]="reportFailure" (saved)="onSaved()" (cancelled)="closeForm()" />
              }
            }
          </div>
        }
      }

      <div class="flex flex-wrap items-end justify-between gap-4">
        <div class="flex flex-wrap items-end gap-4 grow">
          <div class="space-y-1.5 grow max-w-sm">
            <label for="patient-search" class="text-sm font-medium text-foreground">Buscar por nome</label>
            <div class="relative">
              <ng-icon name="lucideSearch" class="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                z-input
                id="patient-search"
                name="search"
                type="search"
                autocomplete="off"
                placeholder="Filtrar paciente..."
                class="h-11 rounded-xl bg-white pl-9 pr-9"
                [value]="search()"
                (input)="search.set($any($event.target).value)"
              />
              @if (search() !== '') {
                <button
                  type="button"
                  aria-label="Limpar busca"
                  (click)="search.set('')"
                  class="admin-pop absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                >
                  <ng-icon name="lucideX" class="size-3.5" />
                </button>
              }
            </div>
          </div>
          <div class="flex items-center min-h-11">
            <z-checkbox
              zId="show-only-inactive"
              [checked]="onlyInactive()"
              (checkChange)="onlyInactive.set($event)"
              class="text-sm text-muted-foreground"
            >
              Mostrar somente inativos
            </z-checkbox>
          </div>
        </div>

        @if (service.loaded() && !service.error()) {
          <p class="text-xs text-muted-foreground tabular-nums min-h-11 flex items-center">
            {{ visible().length }} {{ visible().length === 1 ? 'paciente' : 'pacientes' }}
          </p>
        }
      </div>

      @if (actionError()) {
        <z-alert zType="destructive" zRole="alert" [zDescription]="actionError()!" />
      }

      @if (service.error()) {
        <z-alert zType="destructive" zRole="alert" [zDescription]="service.error()!" />
      } @else if (!service.loaded()) {
        <div class="space-y-3">
          <p class="text-sm text-muted-foreground">Carregando pacientes...</p>
          @for (i of [1, 2, 3]; track i) {
            <z-skeleton class="h-22 w-full rounded-2xl" />
          }
        </div>
      } @else if (visible().length === 0) {
        @if (isFirstUse()) {
          <z-card class="admin-pane rounded-2xl p-6 sm:p-8 shadow-2xs text-center space-y-3">
            <div class="mx-auto flex size-11 items-center justify-center rounded-xl bg-[#D4E6E1]/70 text-[#1C221F]">
              <ng-icon name="lucideUsers" class="size-5" />
            </div>
            <h2 class="font-display text-xl text-foreground">Passo 1 do consultório: cadastre seus pacientes</h2>
            <p class="text-sm text-muted-foreground max-w-md mx-auto leading-relaxed">
              Com o nome e o acordo de cada paciente, o sistema vincula a agenda e calcula os valores sozinho.
            </p>
            <button
              z-button
              type="button"
              class="min-h-11 rounded-xl px-4"
              (click)="openCreate()"
            >
              <ng-icon name="lucidePlus" class="size-4" />
              Novo paciente
            </button>
          </z-card>
        } @else {
          <z-empty zIcon="lucideUsers" [zDescription]="emptyMessage()" class="admin-pane bg-card rounded-2xl border border-border py-10" />
        }
      } @else {
        <ul class="space-y-3 stagger-list">
          @for (patient of visible(); track patient.id) {
            <li>
              <z-card
                class="admin-lift rounded-2xl p-4 shadow-2xs"
                [class.admin-busy]="busyId() === patient.id"
              >
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div class="min-w-0 space-y-0.5">
                    <div class="flex flex-wrap items-center gap-2">
                      <p class="font-medium text-foreground">{{ patient.name }}</p>
                      @if (!patient.active) {
                        <z-badge zType="secondary" class="bg-muted text-muted-foreground">Inativo</z-badge>
                      }
                    </div>
                    <p class="text-sm text-muted-foreground tabular-nums">{{ patient.phone }}</p>
                    <p class="text-sm text-muted-foreground tabular-nums">
                      {{ summary(patient.agreement) }} · {{ patient.agreement.sessionsPerMonth }}
                      {{ patient.agreement.sessionsPerMonth === 1 ? 'sessão/mês' : 'sessões/mês' }}
                    </p>
                  </div>

                  @if (confirmingId() === patient.id) {
                    <div
                      class="admin-pane flex flex-wrap items-center gap-2"
                      role="group"
                      [attr.aria-label]="'Confirmar inativação de ' + patient.name"
                    >
                      <span class="text-sm text-foreground">Inativar {{ patient.name }}?</span>
                      <button
                        z-button
                        zType="destructive"
                        zSize="sm"
                        type="button"
                        [zLoading]="busyId() === patient.id"
                        [zDisabled]="busyId() === patient.id"
                        (click)="setActive(patient, false)"
                      >
                        Confirmar
                      </button>
                      <button
                        z-button
                        zType="outline"
                        zSize="sm"
                        type="button"
                        [zDisabled]="busyId() === patient.id"
                        (click)="confirmingId.set(null)"
                      >
                        Cancelar
                      </button>
                    </div>
                  } @else {
                    <div class="flex flex-wrap items-center gap-2">
                      <button
                        z-button
                        zType="outline"
                        zSize="sm"
                        type="button"
                        [zDisabled]="busyId() === patient.id"
                        (click)="openEdit(patient)"
                      >
                        Editar
                      </button>
                      @if (patient.active) {
                        <button
                          z-button
                          zType="outline"
                          zSize="sm"
                          type="button"
                          [zDisabled]="busyId() === patient.id"
                          (click)="askDeactivate(patient)"
                        >
                          Inativar
                        </button>
                      } @else {
                        <button
                          z-button
                          zType="outline"
                          zSize="sm"
                          type="button"
                          [zLoading]="busyId() === patient.id"
                          [zDisabled]="busyId() === patient.id"
                          (click)="setActive(patient, true)"
                        >
                          Reativar
                        </button>
                      }
                    </div>
                  }
                </div>
              </z-card>
            </li>
          }
        </ul>
      }
    </section>
  `,
})
export class PatientsComponent {
  protected readonly service = inject(PatientsService);
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly formHost = viewChild<ElementRef<HTMLElement>>('formHost');
  private scrollFrame = 0;

  readonly search = signal('');
  readonly onlyInactive = signal(false);
  readonly form = signal<FormState>(
    this.route?.snapshot?.queryParamMap?.get('novo') === '1' ? { mode: 'create' } : { mode: 'closed' },
  );
  readonly confirmingId = signal<string | null>(null);
  readonly busyId = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  protected readonly reportFailure = (message: string) => this.actionError.set(message);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.cancelScroll());
  }

  readonly visible = computed(() => {
    const query = this.search();
    const inactiveOnly = this.onlyInactive();
    return this.service
      .patients()
      .filter(p => (inactiveOnly ? !p.active : p.active) && matchesSearch(p.name, query));
  });

  readonly emptyMessage = computed(() => {
    if (this.search().trim() !== '') return 'Nenhum paciente encontrado para essa busca.';
    return this.onlyInactive()
      ? 'Nenhum paciente inativo.'
      : 'Nenhum paciente ativo. Use "Novo paciente" para cadastrar.';
  });

  protected readonly isFirstUse = computed(
    () => this.service.patients().length === 0 && this.search().trim() === '',
  );

  protected summary(agreement: Agreement): string {
    return agreementSummary(agreement);
  }

  openCreate(): void {
    this.form.set({ mode: 'create' });
    this.scrollFormIntoView();
  }

  openEdit(patient: Patient): void {
    this.confirmingId.set(null);
    this.form.set({ mode: 'edit', patient });
    this.scrollFormIntoView();
  }

  private scrollFormIntoView(): void {
    this.cancelScroll();
    if (typeof requestAnimationFrame !== 'function') return;
    this.scrollFrame = requestAnimationFrame(() => {
      this.scrollFrame = 0;
      const el = this.formHost()?.nativeElement;
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
          block: 'nearest',
        });
      }
    });
  }

  private cancelScroll(): void {
    if (this.scrollFrame && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.scrollFrame);
    }
    this.scrollFrame = 0;
  }

  onSaved(): void {
    this.actionError.set(null);
    this.closeForm();
  }

  closeForm(): void {
    this.form.set({ mode: 'closed' });
  }

  askDeactivate(patient: Patient): void {
    this.actionError.set(null);
    this.confirmingId.set(patient.id);
  }

  async setActive(patient: Patient, active: boolean): Promise<void> {
    if (this.busyId() !== null) return;
    this.actionError.set(null);
    this.busyId.set(patient.id);
    try {
      await this.service.setActive(patient.id, active);
      this.confirmingId.set(null);
    } catch (err) {
      this.actionError.set(
        err instanceof Error
          ? err.message
          : 'Não foi possível confirmar o salvamento. Verifique sua conexão e tente novamente.',
      );
    } finally {
      this.busyId.set(null);
    }
  }
}
