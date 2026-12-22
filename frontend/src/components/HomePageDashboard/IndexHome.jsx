import Navbar from "./Navbar.jsx";
import Home from "./Home.jsx";
import PlatformFeatures from "./PlatformFeatures.jsx";
import ProcessWorkflow from "./ProcessWorkflow.jsx";
import Footer from "./Footer.jsx";
import CollegeShowcase from "./CollegeShowcase.jsx";

function IndexHome() {
  return (
    <div className="min-h-screen bg-canvas text-slate-900">
      <a className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-lg focus:bg-slate-900 focus:px-4 focus:py-3 focus:text-white" href="#main-content">Skip to main content</a>
      <Navbar />
      <main id="main-content" tabIndex={-1}>
        <Home />
        <CollegeShowcase />
        <PlatformFeatures />
        <ProcessWorkflow />
      </main>
      <Footer />
    </div>
  );
}

export default IndexHome;