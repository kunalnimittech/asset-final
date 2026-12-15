









import { Route as rootRouteImport } from './routes/__root'
import { Route as AuthedRouteImport } from './routes/_authed'
import { Route as SiteRouteImport } from './routes/_site'
import { Route as AuthedApprovalsRouteImport } from './routes/_authed/approvals'
import { Route as AuthedAssetsRouteImport } from './routes/_authed/assets'
import { Route as AuthedDashboardRouteImport } from './routes/_authed/dashboard'
import { Route as AuthedDeveloperRouteImport } from './routes/_authed/developer'
import { Route as AuthedInventoryRouteImport } from './routes/_authed/inventory'
import { Route as AuthedLabelsRouteImport } from './routes/_authed/labels'
import { Route as AuthedMaintenanceRouteImport } from './routes/_authed/maintenance'
import { Route as AuthedProcurementsRouteImport } from './routes/_authed/procurements'
import { Route as AuthedProfileRouteImport } from './routes/_authed/profile'
import { Route as AuthedRepairContactsRouteImport } from './routes/_authed/repair-contacts'
import { Route as AuthedReviewRouteImport } from './routes/_authed/review'
import { Route as AuthedScanRouteImport } from './routes/_authed/scan'
import { Route as AuthedSettingsRouteImport } from './routes/_authed/settings'
import { Route as AuthedSetupRouteImport } from './routes/_authed/setup'
import { Route as SiteIndexRouteImport } from './routes/_site/index'
import { Route as SiteHomeRouteImport } from './routes/_site/home'
import { Route as SiteLoginRouteImport } from './routes/_site/login'
import { Route as SiteSignupRouteImport } from './routes/_site/signup'
import { Route as AuthedAssetCodeRouteImport } from './routes/_authed/asset/$code'
import { Route as AuthedBillsIndexRouteImport } from './routes/_authed/bills/index'
import { Route as AuthedBillsBillIdRouteImport } from './routes/_authed/bills/$billId'
import { Route as AuthedBillsNewRouteImport } from './routes/_authed/bills/new'
import { Route as AuthedComplaintsIndexRouteImport } from './routes/_authed/complaints/index'
import { Route as AuthedComplaintsComplaintIdRouteImport } from './routes/_authed/complaints/$complaintId'
import { Route as AuthedComplaintsNewRouteImport } from './routes/_authed/complaints/new'
import { Route as AuthedDocsIndexRouteImport } from './routes/_authed/docs/index'
import { Route as AuthedDocsTopicRouteImport } from './routes/_authed/docs/$topic'
import { Route as AuthedRequestsIndexRouteImport } from './routes/_authed/requests/index'
import { Route as AuthedRequestsRequestIdRouteImport } from './routes/_authed/requests/$requestId'
import { Route as AuthedRequestsNewRouteImport } from './routes/_authed/requests/new'
import { Route as AuthedTeamIndexRouteImport } from './routes/_authed/team/index'
import { Route as AuthedTeamMemberIdRouteImport } from './routes/_authed/team/$memberId'
import { Route as AuthedWorkOrdersIndexRouteImport } from './routes/_authed/work-orders/index'
import { Route as AuthedWorkOrdersWorkOrderIdRouteImport } from './routes/_authed/work-orders/$workOrderId'
import { Route as AuthedWorkOrdersNewRouteImport } from './routes/_authed/work-orders/new'

const AuthedRoute = AuthedRouteImport.update({
  id: '/_authed',
  getParentRoute: () => rootRouteImport,
} as any)
const SiteRoute = SiteRouteImport.update({
  id: '/_site',
  getParentRoute: () => rootRouteImport,
} as any)
const AuthedApprovalsRoute = AuthedApprovalsRouteImport.update({
  id: '/approvals',
  path: '/approvals',
  getParentRoute: () => AuthedRoute,
} as any)
const AuthedAssetsRoute = AuthedAssetsRouteImport.update({
  id: '/assets',
  path: '/assets',
  getParentRoute: () => AuthedRoute,
} as any)
const AuthedDashboardRoute = AuthedDashboardRouteImport.update({
  id: '/dashboard',
  path: '/dashboard',
  getParentRoute: () => AuthedRoute,
} as any)
const AuthedDeveloperRoute = AuthedDeveloperRouteImport.update({
  id: '/developer',
  path: '/developer',
  getParentRoute: () => AuthedRoute,
} as any)
const AuthedInventoryRoute = AuthedInventoryRouteImport.update({
  id: '/inventory',
  path: '/inventory',
  getParentRoute: () => AuthedRoute,
} as any)
const AuthedLabelsRoute = AuthedLabelsRouteImport.update({
  id: '/labels',
  path: '/labels',
  getParentRoute: () => AuthedRoute,
} as any)
const AuthedMaintenanceRoute = AuthedMaintenanceRouteImport.update({
  id: '/maintenance',
  path: '/maintenance',
  getParentRoute: () => AuthedRoute,
} as any)
const AuthedProcurementsRoute = AuthedProcurementsRouteImport.update({
  id: '/procurements',
  path: '/procurements',
  getParentRoute: () => AuthedRoute,
} as any)
const AuthedProfileRoute = AuthedProfileRouteImport.update({
  id: '/profile',
  path: '/profile',
  getParentRoute: () => AuthedRoute,
} as any)
const AuthedRepairContactsRoute = AuthedRepairContactsRouteImport.update({
  id: '/repair-contacts',
  path: '/repair-contacts',
  getParentRoute: () => AuthedRoute,
} as any)
const AuthedReviewRoute = AuthedReviewRouteImport.update({
  id: '/review',
  path: '/review',
  getParentRoute: () => AuthedRoute,
} as any)
const AuthedScanRoute = AuthedScanRouteImport.update({
  id: '/scan',
  path: '/scan',
  getParentRoute: () => AuthedRoute,
} as any)
const AuthedSettingsRoute = AuthedSettingsRouteImport.update({
  id: '/settings',
  path: '/settings',
  getParentRoute: () => AuthedRoute,
} as any)
const AuthedSetupRoute = AuthedSetupRouteImport.update({
  id: '/setup',
  path: '/setup',
  getParentRoute: () => AuthedRoute,
} as any)
const SiteIndexRoute = SiteIndexRouteImport.update({
  id: '/',
  path: '/',
  getParentRoute: () => SiteRoute,
} as any)
const SiteHomeRoute = SiteHomeRouteImport.update({
  id: '/home',
  path: '/home',
  getParentRoute: () => SiteRoute,
} as any)
const SiteLoginRoute = SiteLoginRouteImport.update({
  id: '/login',
  path: '/login',
  getParentRoute: () => SiteRoute,
} as any)
const SiteSignupRoute = SiteSignupRouteImport.update({
  id: '/signup',
  path: '/signup',
  getParentRoute: () => SiteRoute,
} as any)
const AuthedAssetCodeRoute = AuthedAssetCodeRouteImport.update({
  id: '/asset/$code',
  path: '/asset/$code',
  getParentRoute: () => AuthedRoute,
} as any)
const AuthedBillsIndexRoute = AuthedBillsIndexRouteImport.update({
  id: '/bills/',
  path: '/bills/',
  getParentRoute: () => AuthedRoute,
} as any)
const AuthedBillsBillIdRoute = AuthedBillsBillIdRouteImport.update({
  id: '/bills/$billId',
  path: '/bills/$billId',
  getParentRoute: () => AuthedRoute,
} as any)
const AuthedBillsNewRoute = AuthedBillsNewRouteImport.update({
  id: '/bills/new',
  path: '/bills/new',
  getParentRoute: () => AuthedRoute,
} as any)
const AuthedComplaintsIndexRoute = AuthedComplaintsIndexRouteImport.update({
  id: '/complaints/',
  path: '/complaints/',
  getParentRoute: () => AuthedRoute,
} as any)
const AuthedComplaintsComplaintIdRoute =
  AuthedComplaintsComplaintIdRouteImport.update({
    id: '/complaints/$complaintId',
    path: '/complaints/$complaintId',
    getParentRoute: () => AuthedRoute,
  } as any)
const AuthedComplaintsNewRoute = AuthedComplaintsNewRouteImport.update({
  id: '/complaints/new',
  path: '/complaints/new',
  getParentRoute: () => AuthedRoute,
} as any)
const AuthedDocsIndexRoute = AuthedDocsIndexRouteImport.update({
  id: '/docs/',
  path: '/docs/',
  getParentRoute: () => AuthedRoute,
} as any)
const AuthedDocsTopicRoute = AuthedDocsTopicRouteImport.update({
  id: '/docs/$topic',
  path: '/docs/$topic',
  getParentRoute: () => AuthedRoute,
} as any)
const AuthedRequestsIndexRoute = AuthedRequestsIndexRouteImport.update({
  id: '/requests/',
  path: '/requests/',
  getParentRoute: () => AuthedRoute,
} as any)
const AuthedRequestsRequestIdRoute = AuthedRequestsRequestIdRouteImport.update({
  id: '/requests/$requestId',
  path: '/requests/$requestId',
  getParentRoute: () => AuthedRoute,
} as any)
const AuthedRequestsNewRoute = AuthedRequestsNewRouteImport.update({
  id: '/requests/new',
  path: '/requests/new',
  getParentRoute: () => AuthedRoute,
} as any)
const AuthedTeamIndexRoute = AuthedTeamIndexRouteImport.update({
  id: '/team/',
  path: '/team/',
  getParentRoute: () => AuthedRoute,
} as any)
const AuthedTeamMemberIdRoute = AuthedTeamMemberIdRouteImport.update({
  id: '/team/$memberId',
  path: '/team/$memberId',
  getParentRoute: () => AuthedRoute,
} as any)
const AuthedWorkOrdersIndexRoute = AuthedWorkOrdersIndexRouteImport.update({
  id: '/work-orders/',
  path: '/work-orders/',
  getParentRoute: () => AuthedRoute,
} as any)
const AuthedWorkOrdersWorkOrderIdRoute =
  AuthedWorkOrdersWorkOrderIdRouteImport.update({
    id: '/work-orders/$workOrderId',
    path: '/work-orders/$workOrderId',
    getParentRoute: () => AuthedRoute,
  } as any)
const AuthedWorkOrdersNewRoute = AuthedWorkOrdersNewRouteImport.update({
  id: '/work-orders/new',
  path: '/work-orders/new',
  getParentRoute: () => AuthedRoute,
} as any)

export interface FileRoutesByFullPath {
  '/': typeof SiteIndexRoute
  '/approvals': typeof AuthedApprovalsRoute
  '/assets': typeof AuthedAssetsRoute
  '/dashboard': typeof AuthedDashboardRoute
  '/developer': typeof AuthedDeveloperRoute
  '/inventory': typeof AuthedInventoryRoute
  '/labels': typeof AuthedLabelsRoute
  '/maintenance': typeof AuthedMaintenanceRoute
  '/procurements': typeof AuthedProcurementsRoute
  '/profile': typeof AuthedProfileRoute
  '/repair-contacts': typeof AuthedRepairContactsRoute
  '/review': typeof AuthedReviewRoute
  '/scan': typeof AuthedScanRoute
  '/settings': typeof AuthedSettingsRoute
  '/setup': typeof AuthedSetupRoute
  '/home': typeof SiteHomeRoute
  '/login': typeof SiteLoginRoute
  '/signup': typeof SiteSignupRoute
  '/asset/$code': typeof AuthedAssetCodeRoute
  '/bills/$billId': typeof AuthedBillsBillIdRoute
  '/bills/new': typeof AuthedBillsNewRoute
  '/complaints/$complaintId': typeof AuthedComplaintsComplaintIdRoute
  '/complaints/new': typeof AuthedComplaintsNewRoute
  '/docs/$topic': typeof AuthedDocsTopicRoute
  '/requests/$requestId': typeof AuthedRequestsRequestIdRoute
  '/requests/new': typeof AuthedRequestsNewRoute
  '/team/$memberId': typeof AuthedTeamMemberIdRoute
  '/work-orders/$workOrderId': typeof AuthedWorkOrdersWorkOrderIdRoute
  '/work-orders/new': typeof AuthedWorkOrdersNewRoute
  '/bills/': typeof AuthedBillsIndexRoute
  '/complaints/': typeof AuthedComplaintsIndexRoute
  '/docs/': typeof AuthedDocsIndexRoute
  '/requests/': typeof AuthedRequestsIndexRoute
  '/team/': typeof AuthedTeamIndexRoute
  '/work-orders/': typeof AuthedWorkOrdersIndexRoute
}
export interface FileRoutesByTo {
  '/': typeof SiteIndexRoute
  '/approvals': typeof AuthedApprovalsRoute
  '/assets': typeof AuthedAssetsRoute
  '/dashboard': typeof AuthedDashboardRoute
  '/developer': typeof AuthedDeveloperRoute
  '/inventory': typeof AuthedInventoryRoute
  '/labels': typeof AuthedLabelsRoute
  '/maintenance': typeof AuthedMaintenanceRoute
  '/procurements': typeof AuthedProcurementsRoute
  '/profile': typeof AuthedProfileRoute
  '/repair-contacts': typeof AuthedRepairContactsRoute
  '/review': typeof AuthedReviewRoute
  '/scan': typeof AuthedScanRoute
  '/settings': typeof AuthedSettingsRoute
  '/setup': typeof AuthedSetupRoute
  '/home': typeof SiteHomeRoute
  '/login': typeof SiteLoginRoute
  '/signup': typeof SiteSignupRoute
  '/asset/$code': typeof AuthedAssetCodeRoute
  '/bills/$billId': typeof AuthedBillsBillIdRoute
  '/bills/new': typeof AuthedBillsNewRoute
  '/complaints/$complaintId': typeof AuthedComplaintsComplaintIdRoute
  '/complaints/new': typeof AuthedComplaintsNewRoute
  '/docs/$topic': typeof AuthedDocsTopicRoute
  '/requests/$requestId': typeof AuthedRequestsRequestIdRoute
  '/requests/new': typeof AuthedRequestsNewRoute
  '/team/$memberId': typeof AuthedTeamMemberIdRoute
  '/work-orders/$workOrderId': typeof AuthedWorkOrdersWorkOrderIdRoute
  '/work-orders/new': typeof AuthedWorkOrdersNewRoute
  '/bills': typeof AuthedBillsIndexRoute
  '/complaints': typeof AuthedComplaintsIndexRoute
  '/docs': typeof AuthedDocsIndexRoute
  '/requests': typeof AuthedRequestsIndexRoute
  '/team': typeof AuthedTeamIndexRoute
  '/work-orders': typeof AuthedWorkOrdersIndexRoute
}
export interface FileRoutesById {
  __root__: typeof rootRouteImport
  '/_authed': typeof AuthedRouteWithChildren
  '/_site': typeof SiteRouteWithChildren
  '/_authed/approvals': typeof AuthedApprovalsRoute
  '/_authed/assets': typeof AuthedAssetsRoute
  '/_authed/dashboard': typeof AuthedDashboardRoute
  '/_authed/developer': typeof AuthedDeveloperRoute
  '/_authed/inventory': typeof AuthedInventoryRoute
  '/_authed/labels': typeof AuthedLabelsRoute
  '/_authed/maintenance': typeof AuthedMaintenanceRoute
  '/_authed/procurements': typeof AuthedProcurementsRoute
  '/_authed/profile': typeof AuthedProfileRoute
  '/_authed/repair-contacts': typeof AuthedRepairContactsRoute
  '/_authed/review': typeof AuthedReviewRoute
  '/_authed/scan': typeof AuthedScanRoute
  '/_authed/settings': typeof AuthedSettingsRoute
  '/_authed/setup': typeof AuthedSetupRoute
  '/_site/home': typeof SiteHomeRoute
  '/_site/login': typeof SiteLoginRoute
  '/_site/signup': typeof SiteSignupRoute
  '/_site/': typeof SiteIndexRoute
  '/_authed/asset/$code': typeof AuthedAssetCodeRoute
  '/_authed/bills/$billId': typeof AuthedBillsBillIdRoute
  '/_authed/bills/new': typeof AuthedBillsNewRoute
  '/_authed/complaints/$complaintId': typeof AuthedComplaintsComplaintIdRoute
  '/_authed/complaints/new': typeof AuthedComplaintsNewRoute
  '/_authed/docs/$topic': typeof AuthedDocsTopicRoute
  '/_authed/requests/$requestId': typeof AuthedRequestsRequestIdRoute
  '/_authed/requests/new': typeof AuthedRequestsNewRoute
  '/_authed/team/$memberId': typeof AuthedTeamMemberIdRoute
  '/_authed/work-orders/$workOrderId': typeof AuthedWorkOrdersWorkOrderIdRoute
  '/_authed/work-orders/new': typeof AuthedWorkOrdersNewRoute
  '/_authed/bills/': typeof AuthedBillsIndexRoute
  '/_authed/complaints/': typeof AuthedComplaintsIndexRoute
  '/_authed/docs/': typeof AuthedDocsIndexRoute
  '/_authed/requests/': typeof AuthedRequestsIndexRoute
  '/_authed/team/': typeof AuthedTeamIndexRoute
  '/_authed/work-orders/': typeof AuthedWorkOrdersIndexRoute
}
export interface FileRouteTypes {
  fileRoutesByFullPath: FileRoutesByFullPath
  fullPaths:
    | '/'
    | '/approvals'
    | '/assets'
    | '/dashboard'
    | '/developer'
    | '/inventory'
    | '/labels'
    | '/maintenance'
    | '/procurements'
    | '/profile'
    | '/repair-contacts'
    | '/review'
    | '/scan'
    | '/settings'
    | '/setup'
    | '/home'
    | '/login'
    | '/signup'
    | '/asset/$code'
    | '/bills/$billId'
    | '/bills/new'
    | '/complaints/$complaintId'
    | '/complaints/new'
    | '/docs/$topic'
    | '/requests/$requestId'
    | '/requests/new'
    | '/team/$memberId'
    | '/work-orders/$workOrderId'
    | '/work-orders/new'
    | '/bills/'
    | '/complaints/'
    | '/docs/'
    | '/requests/'
    | '/team/'
    | '/work-orders/'
  fileRoutesByTo: FileRoutesByTo
  to:
    | '/'
    | '/approvals'
    | '/assets'
    | '/dashboard'
    | '/developer'
    | '/inventory'
    | '/labels'
    | '/maintenance'
    | '/procurements'
    | '/profile'
    | '/repair-contacts'
    | '/review'
    | '/scan'
    | '/settings'
    | '/setup'
    | '/home'
    | '/login'
    | '/signup'
    | '/asset/$code'
    | '/bills/$billId'
    | '/bills/new'
    | '/complaints/$complaintId'
    | '/complaints/new'
    | '/docs/$topic'
    | '/requests/$requestId'
    | '/requests/new'
    | '/team/$memberId'
    | '/work-orders/$workOrderId'
    | '/work-orders/new'
    | '/bills'
    | '/complaints'
    | '/docs'
    | '/requests'
    | '/team'
    | '/work-orders'
  id:
    | '__root__'
    | '/_authed'
    | '/_site'
    | '/_authed/approvals'
    | '/_authed/assets'
    | '/_authed/dashboard'
    | '/_authed/developer'
    | '/_authed/inventory'
    | '/_authed/labels'
    | '/_authed/maintenance'
    | '/_authed/procurements'
    | '/_authed/profile'
    | '/_authed/repair-contacts'
    | '/_authed/review'
    | '/_authed/scan'
    | '/_authed/settings'
    | '/_authed/setup'
    | '/_site/home'
    | '/_site/login'
    | '/_site/signup'
    | '/_site/'
    | '/_authed/asset/$code'
    | '/_authed/bills/$billId'
    | '/_authed/bills/new'
    | '/_authed/complaints/$complaintId'
    | '/_authed/complaints/new'
    | '/_authed/docs/$topic'
    | '/_authed/requests/$requestId'
    | '/_authed/requests/new'
    | '/_authed/team/$memberId'
    | '/_authed/work-orders/$workOrderId'
    | '/_authed/work-orders/new'
    | '/_authed/bills/'
    | '/_authed/complaints/'
    | '/_authed/docs/'
    | '/_authed/requests/'
    | '/_authed/team/'
    | '/_authed/work-orders/'
  fileRoutesById: FileRoutesById
}
export interface RootRouteChildren {
  AuthedRoute: typeof AuthedRouteWithChildren
  SiteRoute: typeof SiteRouteWithChildren
}

declare module '@tanstack/react-router' {
  interface FileRoutesByPath {
    '/_authed': {
      id: '/_authed'
      path: ''
      fullPath: '/'
      preLoaderRoute: typeof AuthedRouteImport
      parentRoute: typeof rootRouteImport
    }
    '/_site': {
      id: '/_site'
      path: ''
      fullPath: '/'
      preLoaderRoute: typeof SiteRouteImport
      parentRoute: typeof rootRouteImport
    }
    '/_authed/approvals': {
      id: '/_authed/approvals'
      path: '/approvals'
      fullPath: '/approvals'
      preLoaderRoute: typeof AuthedApprovalsRouteImport
      parentRoute: typeof AuthedRoute
    }
    '/_authed/assets': {
      id: '/_authed/assets'
      path: '/assets'
      fullPath: '/assets'
      preLoaderRoute: typeof AuthedAssetsRouteImport
      parentRoute: typeof AuthedRoute
    }
    '/_authed/dashboard': {
      id: '/_authed/dashboard'
      path: '/dashboard'
      fullPath: '/dashboard'
      preLoaderRoute: typeof AuthedDashboardRouteImport
      parentRoute: typeof AuthedRoute
    }
    '/_authed/developer': {
      id: '/_authed/developer'
      path: '/developer'
      fullPath: '/developer'
      preLoaderRoute: typeof AuthedDeveloperRouteImport
      parentRoute: typeof AuthedRoute
    }
    '/_authed/inventory': {
      id: '/_authed/inventory'
      path: '/inventory'
      fullPath: '/inventory'
      preLoaderRoute: typeof AuthedInventoryRouteImport
      parentRoute: typeof AuthedRoute
    }
    '/_authed/labels': {
      id: '/_authed/labels'
      path: '/labels'
      fullPath: '/labels'
      preLoaderRoute: typeof AuthedLabelsRouteImport
      parentRoute: typeof AuthedRoute
    }
    '/_authed/maintenance': {
      id: '/_authed/maintenance'
      path: '/maintenance'
      fullPath: '/maintenance'
      preLoaderRoute: typeof AuthedMaintenanceRouteImport
      parentRoute: typeof AuthedRoute
    }
    '/_authed/procurements': {
      id: '/_authed/procurements'
      path: '/procurements'
      fullPath: '/procurements'
      preLoaderRoute: typeof AuthedProcurementsRouteImport
      parentRoute: typeof AuthedRoute
    }
    '/_authed/profile': {
      id: '/_authed/profile'
      path: '/profile'
      fullPath: '/profile'
      preLoaderRoute: typeof AuthedProfileRouteImport
      parentRoute: typeof AuthedRoute
    }
    '/_authed/repair-contacts': {
      id: '/_authed/repair-contacts'
      path: '/repair-contacts'
      fullPath: '/repair-contacts'
      preLoaderRoute: typeof AuthedRepairContactsRouteImport
      parentRoute: typeof AuthedRoute
    }
    '/_authed/review': {
      id: '/_authed/review'
      path: '/review'
      fullPath: '/review'
      preLoaderRoute: typeof AuthedReviewRouteImport
      parentRoute: typeof AuthedRoute
    }
    '/_authed/scan': {
      id: '/_authed/scan'
      path: '/scan'
      fullPath: '/scan'
      preLoaderRoute: typeof AuthedScanRouteImport
      parentRoute: typeof AuthedRoute
    }
    '/_authed/settings': {
      id: '/_authed/settings'
      path: '/settings'
      fullPath: '/settings'
      preLoaderRoute: typeof AuthedSettingsRouteImport
      parentRoute: typeof AuthedRoute
    }
    '/_authed/setup': {
      id: '/_authed/setup'
      path: '/setup'
      fullPath: '/setup'
      preLoaderRoute: typeof AuthedSetupRouteImport
      parentRoute: typeof AuthedRoute
    }
    '/_site/': {
      id: '/_site/'
      path: '/'
      fullPath: '/'
      preLoaderRoute: typeof SiteIndexRouteImport
      parentRoute: typeof SiteRoute
    }
    '/_site/home': {
      id: '/_site/home'
      path: '/home'
      fullPath: '/home'
      preLoaderRoute: typeof SiteHomeRouteImport
      parentRoute: typeof SiteRoute
    }
    '/_site/login': {
      id: '/_site/login'
      path: '/login'
      fullPath: '/login'
      preLoaderRoute: typeof SiteLoginRouteImport
      parentRoute: typeof SiteRoute
    }
    '/_site/signup': {
      id: '/_site/signup'
      path: '/signup'
      fullPath: '/signup'
      preLoaderRoute: typeof SiteSignupRouteImport
      parentRoute: typeof SiteRoute
    }
    '/_authed/asset/$code': {
      id: '/_authed/asset/$code'
      path: '/asset/$code'
      fullPath: '/asset/$code'
      preLoaderRoute: typeof AuthedAssetCodeRouteImport
      parentRoute: typeof AuthedRoute
    }
    '/_authed/bills/': {
      id: '/_authed/bills/'
      path: '/bills'
      fullPath: '/bills/'
      preLoaderRoute: typeof AuthedBillsIndexRouteImport
      parentRoute: typeof AuthedRoute
    }
    '/_authed/bills/$billId': {
      id: '/_authed/bills/$billId'
      path: '/bills/$billId'
      fullPath: '/bills/$billId'
      preLoaderRoute: typeof AuthedBillsBillIdRouteImport
      parentRoute: typeof AuthedRoute
    }
    '/_authed/bills/new': {
      id: '/_authed/bills/new'
      path: '/bills/new'
      fullPath: '/bills/new'
      preLoaderRoute: typeof AuthedBillsNewRouteImport
      parentRoute: typeof AuthedRoute
    }
    '/_authed/complaints/': {
      id: '/_authed/complaints/'
      path: '/complaints'
      fullPath: '/complaints/'
      preLoaderRoute: typeof AuthedComplaintsIndexRouteImport
      parentRoute: typeof AuthedRoute
    }
    '/_authed/complaints/$complaintId': {
      id: '/_authed/complaints/$complaintId'
      path: '/complaints/$complaintId'
      fullPath: '/complaints/$complaintId'
      preLoaderRoute: typeof AuthedComplaintsComplaintIdRouteImport
      parentRoute: typeof AuthedRoute
    }
    '/_authed/complaints/new': {
      id: '/_authed/complaints/new'
      path: '/complaints/new'
      fullPath: '/complaints/new'
      preLoaderRoute: typeof AuthedComplaintsNewRouteImport
      parentRoute: typeof AuthedRoute
    }
    '/_authed/docs/': {
      id: '/_authed/docs/'
      path: '/docs'
      fullPath: '/docs/'
      preLoaderRoute: typeof AuthedDocsIndexRouteImport
      parentRoute: typeof AuthedRoute
    }
    '/_authed/docs/$topic': {
      id: '/_authed/docs/$topic'
      path: '/docs/$topic'
      fullPath: '/docs/$topic'
      preLoaderRoute: typeof AuthedDocsTopicRouteImport
      parentRoute: typeof AuthedRoute
    }
    '/_authed/requests/': {
      id: '/_authed/requests/'
      path: '/requests'
      fullPath: '/requests/'
      preLoaderRoute: typeof AuthedRequestsIndexRouteImport
      parentRoute: typeof AuthedRoute
    }
    '/_authed/requests/$requestId': {
      id: '/_authed/requests/$requestId'
      path: '/requests/$requestId'
      fullPath: '/requests/$requestId'
      preLoaderRoute: typeof AuthedRequestsRequestIdRouteImport
      parentRoute: typeof AuthedRoute
    }
    '/_authed/requests/new': {
      id: '/_authed/requests/new'
      path: '/requests/new'
      fullPath: '/requests/new'
      preLoaderRoute: typeof AuthedRequestsNewRouteImport
      parentRoute: typeof AuthedRoute
    }
    '/_authed/team/': {
      id: '/_authed/team/'
      path: '/team'
      fullPath: '/team/'
      preLoaderRoute: typeof AuthedTeamIndexRouteImport
      parentRoute: typeof AuthedRoute
    }
    '/_authed/team/$memberId': {
      id: '/_authed/team/$memberId'
      path: '/team/$memberId'
      fullPath: '/team/$memberId'
      preLoaderRoute: typeof AuthedTeamMemberIdRouteImport
      parentRoute: typeof AuthedRoute
    }
    '/_authed/work-orders/': {
      id: '/_authed/work-orders/'
      path: '/work-orders'
      fullPath: '/work-orders/'
      preLoaderRoute: typeof AuthedWorkOrdersIndexRouteImport
      parentRoute: typeof AuthedRoute
    }
    '/_authed/work-orders/$workOrderId': {
      id: '/_authed/work-orders/$workOrderId'
      path: '/work-orders/$workOrderId'
      fullPath: '/work-orders/$workOrderId'
      preLoaderRoute: typeof AuthedWorkOrdersWorkOrderIdRouteImport
      parentRoute: typeof AuthedRoute
    }
    '/_authed/work-orders/new': {
      id: '/_authed/work-orders/new'
      path: '/work-orders/new'
      fullPath: '/work-orders/new'
      preLoaderRoute: typeof AuthedWorkOrdersNewRouteImport
      parentRoute: typeof AuthedRoute
    }
  }
}

interface AuthedRouteChildren {
  AuthedApprovalsRoute: typeof AuthedApprovalsRoute
  AuthedAssetsRoute: typeof AuthedAssetsRoute
  AuthedDashboardRoute: typeof AuthedDashboardRoute
  AuthedDeveloperRoute: typeof AuthedDeveloperRoute
  AuthedInventoryRoute: typeof AuthedInventoryRoute
  AuthedLabelsRoute: typeof AuthedLabelsRoute
  AuthedMaintenanceRoute: typeof AuthedMaintenanceRoute
  AuthedProcurementsRoute: typeof AuthedProcurementsRoute
  AuthedProfileRoute: typeof AuthedProfileRoute
  AuthedRepairContactsRoute: typeof AuthedRepairContactsRoute
  AuthedReviewRoute: typeof AuthedReviewRoute
  AuthedScanRoute: typeof AuthedScanRoute
  AuthedSettingsRoute: typeof AuthedSettingsRoute
  AuthedSetupRoute: typeof AuthedSetupRoute
  AuthedAssetCodeRoute: typeof AuthedAssetCodeRoute
  AuthedBillsBillIdRoute: typeof AuthedBillsBillIdRoute
  AuthedBillsNewRoute: typeof AuthedBillsNewRoute
  AuthedComplaintsComplaintIdRoute: typeof AuthedComplaintsComplaintIdRoute
  AuthedComplaintsNewRoute: typeof AuthedComplaintsNewRoute
  AuthedDocsTopicRoute: typeof AuthedDocsTopicRoute
  AuthedRequestsRequestIdRoute: typeof AuthedRequestsRequestIdRoute
  AuthedRequestsNewRoute: typeof AuthedRequestsNewRoute
  AuthedTeamMemberIdRoute: typeof AuthedTeamMemberIdRoute
  AuthedWorkOrdersWorkOrderIdRoute: typeof AuthedWorkOrdersWorkOrderIdRoute
  AuthedWorkOrdersNewRoute: typeof AuthedWorkOrdersNewRoute
  AuthedBillsIndexRoute: typeof AuthedBillsIndexRoute
  AuthedComplaintsIndexRoute: typeof AuthedComplaintsIndexRoute
  AuthedDocsIndexRoute: typeof AuthedDocsIndexRoute
  AuthedRequestsIndexRoute: typeof AuthedRequestsIndexRoute
  AuthedTeamIndexRoute: typeof AuthedTeamIndexRoute
  AuthedWorkOrdersIndexRoute: typeof AuthedWorkOrdersIndexRoute
}

const AuthedRouteChildren: AuthedRouteChildren = {
  AuthedApprovalsRoute: AuthedApprovalsRoute,
  AuthedAssetsRoute: AuthedAssetsRoute,
  AuthedDashboardRoute: AuthedDashboardRoute,
  AuthedDeveloperRoute: AuthedDeveloperRoute,
  AuthedInventoryRoute: AuthedInventoryRoute,
  AuthedLabelsRoute: AuthedLabelsRoute,
  AuthedMaintenanceRoute: AuthedMaintenanceRoute,
  AuthedProcurementsRoute: AuthedProcurementsRoute,
  AuthedProfileRoute: AuthedProfileRoute,
  AuthedRepairContactsRoute: AuthedRepairContactsRoute,
  AuthedReviewRoute: AuthedReviewRoute,
  AuthedScanRoute: AuthedScanRoute,
  AuthedSettingsRoute: AuthedSettingsRoute,
  AuthedSetupRoute: AuthedSetupRoute,
  AuthedAssetCodeRoute: AuthedAssetCodeRoute,
  AuthedBillsBillIdRoute: AuthedBillsBillIdRoute,
  AuthedBillsNewRoute: AuthedBillsNewRoute,
  AuthedComplaintsComplaintIdRoute: AuthedComplaintsComplaintIdRoute,
  AuthedComplaintsNewRoute: AuthedComplaintsNewRoute,
  AuthedDocsTopicRoute: AuthedDocsTopicRoute,
  AuthedRequestsRequestIdRoute: AuthedRequestsRequestIdRoute,
  AuthedRequestsNewRoute: AuthedRequestsNewRoute,
  AuthedTeamMemberIdRoute: AuthedTeamMemberIdRoute,
  AuthedWorkOrdersWorkOrderIdRoute: AuthedWorkOrdersWorkOrderIdRoute,
  AuthedWorkOrdersNewRoute: AuthedWorkOrdersNewRoute,
  AuthedBillsIndexRoute: AuthedBillsIndexRoute,
  AuthedComplaintsIndexRoute: AuthedComplaintsIndexRoute,
  AuthedDocsIndexRoute: AuthedDocsIndexRoute,
  AuthedRequestsIndexRoute: AuthedRequestsIndexRoute,
  AuthedTeamIndexRoute: AuthedTeamIndexRoute,
  AuthedWorkOrdersIndexRoute: AuthedWorkOrdersIndexRoute,
}

const AuthedRouteWithChildren =
  AuthedRoute._addFileChildren(AuthedRouteChildren)

interface SiteRouteChildren {
  SiteHomeRoute: typeof SiteHomeRoute
  SiteLoginRoute: typeof SiteLoginRoute
  SiteSignupRoute: typeof SiteSignupRoute
  SiteIndexRoute: typeof SiteIndexRoute
}

const SiteRouteChildren: SiteRouteChildren = {
  SiteHomeRoute: SiteHomeRoute,
  SiteLoginRoute: SiteLoginRoute,
  SiteSignupRoute: SiteSignupRoute,
  SiteIndexRoute: SiteIndexRoute,
}

const SiteRouteWithChildren = SiteRoute._addFileChildren(SiteRouteChildren)

const rootRouteChildren: RootRouteChildren = {
  AuthedRoute: AuthedRouteWithChildren,
  SiteRoute: SiteRouteWithChildren,
}
export const routeTree = rootRouteImport
  ._addFileChildren(rootRouteChildren)
  ._addFileTypes<FileRouteTypes>()
