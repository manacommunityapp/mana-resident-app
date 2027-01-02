import { useCallback, useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { createAnalyticsHubApi, type AnalyticsModuleInfo, type AnalyticsReport } from '@manacommunityapp/api-sdk';
import {
  AnalyticsHubIndexView,
  AnalyticsReportPageView,
  isoLocalDate,
  lastAnalyticsDays,
} from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const analyticsApi = createAnalyticsHubApi(api);
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Maps Analytics Hub links onto extracted personal/resident routes in mana-resident-app. */
function resolveResidentAnalyticsLink(link: string | null): string | null {
  if (!link) return null;
  const path = link.split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/';
  if (path === '/bookings' || path === '/facility-bookings' || path.startsWith('/resource-booking')) return '/bookings';
  if (path === '/events' || path.startsWith('/events/')) return '/events';
  if (path === '/facilities' || path.startsWith('/facilities/')) return '/facilities';
  if (path === '/helpdesk' || path.startsWith('/helpdesk/') || path === '/complaints') return '/helpdesk';
  if (path === '/marketplace' || path.startsWith('/marketplace/') || path === '/orders') return '/marketplace';
  if (path === '/fresh' || path === '/food') return '/fresh';
  if (path === '/deals' || path.startsWith('/deals/') || path === '/group-buying') return '/deals';
  if (path === '/visitors') return '/visitors';
  if (path === '/health' || path === '/wellness') return '/health';
  if (path === '/workforce') return '/workforce';
  if (path === '/society-dues' || path === '/finance' || path === '/finance/maintenance') return '/society-dues';
  if (path === '/my-money' || path === '/payments') return '/personal-finance';
  if (path === '/attendance' || path === '/exams' || path === '/admissions' || path === '/academy') return '/activities';
  return null;
}

export default function ResidentAnalyticsPage() {
  const { module: moduleKey, page: pageKey } = useParams();
  const [search, setSearch] = useSearchParams();
  const navigate = useNavigate();

  const [modules, setModules] = useState<AnalyticsModuleInfo[] | null>(null);
  const [modulesLoading, setModulesLoading] = useState(true);
  const [modulesError, setModulesError] = useState('');

  const [report, setReport] = useState<AnalyticsReport | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState('');

  const loadModules = useCallback(async () => {
    setModulesLoading(true);
    setModulesError('');
    try {
      const list = await analyticsApi.getModules();
      setModules(list.filter((item) => item.scope === 'PERSONAL'));
    } catch (cause) {
      setModulesError(cause instanceof Error ? cause.message : 'Your analytics could not be loaded.');
    } finally {
      setModulesLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadModules();
  }, [loadModules]);

  const defaults = lastAnalyticsDays(30);
  const from = ISO_DATE.test(search.get('from') ?? '') ? search.get('from')! : defaults.from;
  const to = ISO_DATE.test(search.get('to') ?? '') ? search.get('to')! : defaults.to;
  const setPeriod = (period: { from: string; to: string }) => setSearch(period, { replace: true });

  const activeModule = moduleKey ? modules?.find((candidate) => candidate.key === moduleKey) : undefined;
  const activePage = pageKey ? activeModule?.pages.find((candidate) => candidate.key === pageKey) : undefined;

  const loadReport = useCallback(async () => {
    if (!activeModule || !activePage || from > to) return;
    setReportLoading(true);
    setReportError('');
    try {
      setReport(await analyticsApi.getReport(activeModule.key, activePage.key, { from, to }));
    } catch (cause) {
      setReportError(cause instanceof Error ? cause.message : 'These figures could not be loaded.');
    } finally {
      setReportLoading(false);
    }
  }, [activeModule, activePage, from, to]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  if (!moduleKey) {
    return (
      <AnalyticsHubIndexView
        title="My analytics"
        description="Your society bills, payments, children's school progress, bookings, events, orders, and work attendance"
        modules={modules}
        loading={modulesLoading}
        error={modulesError}
        emptyMessage="No personal analytics are enabled for this community."
        onRetry={() => void loadModules()}
        onOpenModule={(key) => navigate(`/analytics/${encodeURIComponent(key)}`)}
        onOpenPage={(key, nextPage) => {
          const query = search.toString();
          navigate({ pathname: `/analytics/${key}/${nextPage}`, search: query ? `?${query}` : '' });
        }}
      />
    );
  }

  if (modulesLoading) {
    return (
      <AnalyticsHubIndexView
        title="My analytics"
        modules={null}
        loading
        onOpenModule={(key) => navigate(`/analytics/${encodeURIComponent(key)}`)}
      />
    );
  }

  if (modulesError) {
    return (
      <AnalyticsHubIndexView
        title="My analytics"
        modules={null}
        error={modulesError}
        onRetry={() => void loadModules()}
        onOpenModule={(key) => navigate(`/analytics/${encodeURIComponent(key)}`)}
      />
    );
  }

  if (!activeModule) {
    return (
      <AnalyticsHubIndexView
        title="My analytics"
        modules={[]}
        emptyMessage="These personal analytics are not available for this community."
        onOpenModule={(key) => navigate(`/analytics/${encodeURIComponent(key)}`)}
      />
    );
  }

  if (!activePage) {
    const query = search.toString();
    return (
      <Navigate
        to={{ pathname: `/analytics/${activeModule.key}/${activeModule.pages[0].key}`, search: query ? `?${query}` : '' }}
        replace
      />
    );
  }

  return (
    <AnalyticsReportPageView
      module={activeModule}
      page={activePage}
      modules={modules}
      from={from}
      to={to}
      maxDate={isoLocalDate(new Date())}
      report={report}
      loading={reportLoading && !report}
      fetching={reportLoading}
      error={reportError}
      onBack={() => navigate('/analytics')}
      onSelectModule={(nextModule) => navigate(`/analytics/${encodeURIComponent(nextModule)}`)}
      onSelectPage={(nextPage) => {
        const query = search.toString();
        navigate({ pathname: `/analytics/${activeModule.key}/${nextPage}`, search: query ? `?${query}` : '' });
      }}
      onChangePeriod={setPeriod}
      onRefresh={() => void loadReport()}
      resolveLink={resolveResidentAnalyticsLink}
      onNavigateLink={(href) => navigate(href)}
    />
  );
}
