import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";
import Layout from "./components/Layout";

// Pages load on demand so the first visit downloads only what it needs.
const CapacityLeakAudit = lazy(() => import("./pages/CapacityLeakAudit"));
const ClarityPro = lazy(() => import("./pages/ClarityPro"));
const Constance = lazy(() => import("./pages/Constance"));
const ExecutiveAIStrategy = lazy(() => import("./pages/ExecutiveAIStrategy"));
const HandbookDownload = lazy(() => import("@/pages/HandbookDownload"));
const Handbook = lazy(() => import("@/pages/Handbook"));
const VictorsCircleLeadershipAcademy = lazy(() => import("@/pages/VictorsCircleLeadershipAcademy"));
const EntrepreneurAssessment = lazy(() => import("@/pages/EntrepreneurAssessment"));
const BusinessFastTrack = lazy(() => import("@/pages/BusinessFastTrack"));
const About = lazy(() => import("./pages/About"));
const Contact = lazy(() => import("./pages/Contact"));
const StrategyCall = lazy(() => import("./pages/StrategyCall"));
const Privacy = lazy(() => import("./pages/Privacy"));
const Terms = lazy(() => import("./pages/Terms"));
const RefundPolicy = lazy(() => import("./pages/RefundPolicy"));
const VideoExperience = lazy(() => import("./pages/VideoExperience"));
const VideoExperienceWatch = lazy(() => import("./pages/VideoExperience").then((m) => ({ default: m.VideoExperienceWatch })));

function Router() {
  return (
    <Layout>
      <Suspense fallback={<div className="min-h-screen bg-cream" />}>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/capacity-leak-audit" component={CapacityLeakAudit} />
        <Route path="/clarity-pro" component={ClarityPro} />
        <Route path="/constance" component={Constance} />
        <Route path="/executive-ai-strategy" component={ExecutiveAIStrategy} />
        <Route path="/handbook" component={Handbook} />
        <Route path="/handbook-download" component={HandbookDownload} />
        <Route path="/subscribe-confirmed">
          <section className="pt-36 pb-24 bg-cream">
            <div className="container max-w-2xl text-center">
              <h1 className="font-display text-4xl text-charcoal mb-5">Thank you for confirming your email.</h1>
              <p className="font-body text-charcoal-light mb-7">Watch your inbox for practical business-building guidance from Kingdom Solutions Business &amp; AI™.</p>
              <a href="/entrepreneur-assessment" className="btn-gold rounded-sm inline-flex">Take the Readiness Check</a>
            </div>
          </section>
        </Route>
        <Route path="/victors-circle-leadership-academy" component={VictorsCircleLeadershipAcademy} />
        <Route path="/entrepreneur-assessment" component={EntrepreneurAssessment} />
        <Route path="/business-fast-track" component={BusinessFastTrack} />
        <Route path="/video-experience/watch" component={VideoExperienceWatch} />
        <Route path="/video-experience" component={VideoExperience} />
        <Route path="/about" component={About} />
        <Route path="/contact" component={Contact} />
        <Route path="/strategy-call" component={StrategyCall} />
        <Route path="/privacy" component={Privacy} />
        <Route path="/terms" component={Terms} />
        <Route path="/refund-policy" component={RefundPolicy} />
        <Route path="/404" component={NotFound} />
        <Route component={NotFound} />
      </Switch>
      </Suspense>
    </Layout>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <Toaster />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
