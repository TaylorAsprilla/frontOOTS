import { Routes } from '@angular/router';
import { familyRelationshipResolver } from '../../core/resolvers/family-relationship.resolver';
import { academicLevelResolver } from '../../core/resolvers/academic-level.resolver';
import { incomeSourceResolver } from '../../core/resolvers/income-source.resolver';
import { incomeLevelResolver } from '../../core/resolvers/income-level.resolver';
import { housingTypeResolver } from '../../core/resolvers/housing-type.resolver';
import { processTypeResolver } from '../configuration/process-types/process-type.resolver';
import { approachTypeResolver } from '../configuration/approach-types/approach-type.resolver';
import { unsavedChangesGuard } from '../../core/guards/unsaved-changes.guard';
import { roleGuard } from '../../core/guards/role.guard';

/**
 * Cases module routes configuration
 * Uses standalone components with lazy loading
 */
export const CASES_ROUTES: Routes = [
  {
    path: '',
    redirectTo: 'list',
    pathMatch: 'full',
  },
  {
    path: 'list',
    loadComponent: () => import('./case-list/case-list.component').then((m) => m.CaseListComponent),
    title: 'Cases - List',
    data: {
      breadcrumb: 'cases.list',
    },
  },
  {
    path: 'transfer-approvals',
    canActivate: [roleGuard(['ADMIN', 'ADMIN_COUNTRY', 'SUPERVISOR'])],
    loadComponent: () =>
      import('./transfer-approvals/transfer-approvals.component').then((m) => m.TransferApprovalsComponent),
    title: 'Cases - Transfer approvals',
    data: {
      breadcrumb: 'Aprobación de transferencias',
    },
  },
  {
    path: 'agenda',
    loadComponent: () => import('./agenda/agenda.component').then((m) => m.AgendaComponent),
    title: 'Cases - Agenda',
    data: {
      breadcrumb: 'agenda.title',
    },
  },
  {
    path: 'transfer-history',
    // El backend decide qué ve cada rol (todo, su país o sus asignaciones)
    canActivate: [
      roleGuard(['ADMIN', 'ADMIN_COUNTRY', 'SUPERVISOR', 'COORDINADOR', 'PSICOLOGO', 'ORIENTADOR', 'TRABAJO_SOCIAL', 'USER']),
    ],
    loadComponent: () => import('./transfer-history/transfer-history.component').then((m) => m.TransferHistoryComponent),
    title: 'Cases - Transfer history',
    data: {
      breadcrumb: 'transferHistory.title',
    },
  },
  {
    path: 'transfer-reports',
    canActivate: [roleGuard(['ADMIN', 'COORDINADOR', 'SUPERVISOR', 'PSICOLOGO', 'ORIENTADOR', 'TRABAJO_SOCIAL'])],
    loadComponent: () =>
      import('./transfer-reports/transfer-reports.component').then((m) => m.TransferReportsComponent),
    title: 'Cases - Transfer reports',
    data: {
      breadcrumb: 'Informes de transferencia',
    },
  },
  {
    path: 'supervision',
    canActivate: [roleGuard(['ADMIN', 'ADMIN_COUNTRY', 'SUPERVISOR'])],
    loadComponent: () =>
      import('../supervision/supervision-reviews/supervision-reviews.component').then((m) => m.SupervisionReviewsComponent),
    title: 'Supervision',
    data: {
      breadcrumb: 'Supervisión',
    },
  },
  {
    path: 'create/:participantId',
    canActivate: [roleGuard(['ADMIN', 'ADMIN_COUNTRY', 'COORDINADOR', 'TRABAJO_SOCIAL'])],
    loadComponent: () => import('./create-case/create-case.component').then((m) => m.CreateCaseComponent),
    title: 'Cases - Create New',
    canDeactivate: [unsavedChangesGuard],
    data: {
      breadcrumb: 'cases.create',
    },
    resolve: {
      familyRelationships: familyRelationshipResolver,
      academicLevels: academicLevelResolver,
      incomeSources: incomeSourceResolver,
      incomeLevels: incomeLevelResolver,
      housingTypes: housingTypeResolver,
      processTypes: processTypeResolver,
      approachTypes: approachTypeResolver,
    },
  },
  {
    path: 'edit/:id',
    loadComponent: () => import('./create-case/create-case.component').then((m) => m.CreateCaseComponent),
    title: 'Cases - Edit',
    canDeactivate: [unsavedChangesGuard],
    data: {
      breadcrumb: 'cases.edit',
      mode: 'edit',
    },
    resolve: {
      familyRelationships: familyRelationshipResolver,
      academicLevels: academicLevelResolver,
      incomeSources: incomeSourceResolver,
      incomeLevels: incomeLevelResolver,
      housingTypes: housingTypeResolver,
      processTypes: processTypeResolver,
      approachTypes: approachTypeResolver,
    },
  },
  {
    path: 'detail/:id',
    loadComponent: () => import('./create-case/create-case.component').then((m) => m.CreateCaseComponent),
    title: 'Cases - Details',
    data: {
      breadcrumb: 'cases.detail',
      mode: 'view',
    },
    resolve: {
      familyRelationships: familyRelationshipResolver,
      academicLevels: academicLevelResolver,
      incomeSources: incomeSourceResolver,
      incomeLevels: incomeLevelResolver,
      housingTypes: housingTypeResolver,
      processTypes: processTypeResolver,
      approachTypes: approachTypeResolver,
    },
  },
  {
    path: ':caseId/discussions',
    loadChildren: () =>
      import('./case-discussions/routes/case-discussions.routes').then((m) => m.CASE_DISCUSSION_ROUTES),
    title: 'Case Discussions',
    data: {
      breadcrumb: 'Discusiones del caso',
    },
  },
  {
    path: '**',
    redirectTo: 'list',
  },
];
