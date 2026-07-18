import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Route, Switch, Router as WouterRouter, Link } from 'wouter';
import Home from './pages/home';
import Register from './pages/register';
import Registry from './pages/registry';

const queryClient = new QueryClient();

function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground selection:bg-primary selection:text-primary-foreground">
      <header className="border-b-4 border-foreground px-4 md:px-6 py-4 flex flex-col md:flex-row items-center justify-between sticky top-0 bg-background z-50 gap-3 md:gap-0">
        <div className="font-serif font-bold text-lg md:text-xl tracking-tight uppercase text-center">
          SGSITS Alumni Assoc.
        </div>
        <nav className="flex items-center gap-4 md:gap-6 font-bold text-xs md:text-sm uppercase tracking-widest flex-wrap justify-center">
          <Link href="/" className="hover:text-primary transition-colors py-1 md:py-2">
            Scan & Register
          </Link>
          <Link href="/registry" className="hover:text-primary transition-colors py-1 md:py-2">
            Registry
          </Link>
        </nav>
      </header>
      <main className="flex-1 flex flex-col">
        {children}
      </main>
    </div>
  );
}

function Router() {
  return (
    <Layout>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/register" component={Register} />
        <Route path="/registry" component={Registry} />
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
