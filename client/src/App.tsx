import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";
import CapacityLeakAudit from "./pages/CapacityLeakAudit";
import ClarityPro from "./pages/ClarityPro";
import Constance from "./pages/Constance";
import ExecutiveAIStrategy from "./pages/ExecutiveAIStrategy";
import HandbookDownload from "@/pages/HandbookDownload";
import Handbook from "@/pages/Handbook";
import VictorsCircleLeadershipAcademy from "@/pages/VictorsCircleLeadershipAcademy";
import EntrepreneurAssessment from "@/pages/EntrepreneurAssessment";
import BusinessFastTrack from "@/pages/BusinessFastTrack";
import About from "./pages/About";
import Contact from "./pages/Contact";
import StrategyCall from "./pages/StrategyCall";
import Privacy from "./pages/Privacy";
import Terms from "./pages/Terms";
import RefundPolicy from "./pages/RefundPolicy";
import Layout from "./components/Layout";
import VideoExperience, { VideoExperienceWatch } from "./pages/VideoExperience";

function Router() {
  return (
    <Layout>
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
