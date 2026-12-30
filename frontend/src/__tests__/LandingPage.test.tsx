import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LandingPage } from '../pages/LandingPage';

function renderLandingPage() {
  const onLaunchDashboard = vi.fn();
  const onOpenDashboardPage = vi.fn();

  render(
    <LandingPage
      onLaunchDashboard={onLaunchDashboard}
      onOpenDashboardPage={onOpenDashboardPage}
    />,
  );

  return { onLaunchDashboard, onOpenDashboardPage };
}

describe('LandingPage', () => {
  it('renders the hero, section navigation, and every landing section', () => {
    renderLandingPage();

    expect(
      screen.getByRole('heading', { level: 1, name: /See the Signal/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('Protect What Matters.')).toBeInTheDocument();
    expect(
      screen.getByText(/AMBER brings together satellite observations/i),
    ).toBeInTheDocument();

    const sectionNav = screen.getByRole('navigation', { name: 'Landing page sections' });
    expect(within(sectionNav).getAllByRole('link')).toHaveLength(5);
    expect(within(sectionNav).getByRole('link', { name: 'Platform' })).toHaveAttribute(
      'href',
      '#platform',
    );
    expect(
      within(sectionNav).getByRole('link', { name: 'How It Works' }),
    ).toHaveAttribute('href', '#how-it-works');
    expect(
      within(sectionNav).getByRole('link', { name: 'Satellite Intelligence' }),
    ).toHaveAttribute('href', '#satellite');
    expect(within(sectionNav).getByRole('link', { name: 'AI Detection' })).toHaveAttribute(
      'href',
      '#ai-detection',
    );
    expect(within(sectionNav).getByRole('link', { name: 'Technology' })).toHaveAttribute(
      'href',
      '#technology',
    );

    for (const sectionId of [
      'platform',
      'how-it-works',
      'satellite',
      'ai-detection',
      'technology',
    ]) {
      expect(document.getElementById(sectionId)).toBeInTheDocument();
    }

    expect(
      screen.getByRole('heading', {
        level: 2,
        name: /One operating picture, from orbit to field review/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {
        level: 2,
        name: /From raw observation to reviewed intelligence/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: /See heat\. Understand its context/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: /Camera evidence, clearly framed/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: /A focused stack\. Nothing ornamental/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: /From signal to informed action/i }),
    ).toBeInTheDocument();

    for (const capability of [
      'Satellite Intelligence',
      'Geospatial Monitoring',
      'Thermal Anomaly Analysis',
      'Computer Vision Detection',
      'Evidence Correlation',
      'Human-Reviewed Alerts',
    ]) {
      expect(screen.getByRole('heading', { level: 3, name: capability })).toBeInTheDocument();
    }

    for (const step of ['Ingest', 'Detect', 'Map & Correlate', 'Review']) {
      expect(screen.getByRole('heading', { level: 3, name: step })).toBeInTheDocument();
    }

    expect(
      screen.getByText(/is not, by itself, a confirmed wildfire/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/It does not create an incident or alert automatically/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/A thermal anomaly is not a confirmed wildfire/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/A candidate detection is not a confirmed incident/i)).toBeInTheDocument();
    expect(screen.getByText(/Illustrative frame · Not a real detection/i)).toBeInTheDocument();
    expect(screen.getByText(/Illustrative composite · Not a live data feed/i)).toBeInTheDocument();
    expect(screen.getByText(/Earth-at-night visual: NASA's Scientific Visualization Studio/i)).toBeInTheDocument();
    expect(screen.getByText(/require human review and are not automatically approved or dispatched/i)).toBeInTheDocument();
  });

  it('wires launch actions and footer dashboard links', () => {
    const { onLaunchDashboard, onOpenDashboardPage } = renderLandingPage();

    const launchButtons = screen.getAllByRole('button', { name: /Launch Dashboard/i });
    expect(launchButtons.length).toBeGreaterThanOrEqual(3);

    fireEvent.click(launchButtons[0]);
    expect(onLaunchDashboard).toHaveBeenCalledTimes(1);

    expect(screen.getByRole('link', { name: /Explore Platform/i })).toHaveAttribute(
      'href',
      '#platform',
    );

    const operationsNav = screen.getByRole('navigation', { name: 'Footer operations links' });
    const overviewLink = within(operationsNav).getByRole('link', { name: 'Overview' });
    expect(overviewLink).toHaveAttribute('href', '/dashboard/overview');

    fireEvent.click(overviewLink);
    expect(onOpenDashboardPage).toHaveBeenCalledWith('overview');
  });

  it('opens and closes the responsive mobile menu', () => {
    renderLandingPage();

    const menuButton = screen.getByRole('button', { name: /Open navigation menu/i });
    expect(menuButton).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.queryByRole('navigation', { name: 'Mobile landing page sections' }),
    ).not.toBeInTheDocument();

    fireEvent.click(menuButton);

    expect(
      screen.getByRole('button', { name: /Close navigation menu/i }),
    ).toHaveAttribute('aria-expanded', 'true');

    const mobileNav = screen.getByRole('navigation', {
      name: 'Mobile landing page sections',
    });
    const aiDetectionLink = within(mobileNav).getByRole('link', { name: /AI Detection/i });
    expect(aiDetectionLink).toHaveAttribute('href', '#ai-detection');

    fireEvent.click(aiDetectionLink);

    expect(screen.getByRole('button', { name: /Open navigation menu/i })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('keeps scroll-reveal content visible when IntersectionObserver is unavailable', () => {
    expect(typeof IntersectionObserver).toBe('undefined');

    const { container } = render(
      <LandingPage onLaunchDashboard={vi.fn()} onOpenDashboardPage={vi.fn()} />,
    );

    expect(container.querySelectorAll('.reveal-hidden')).toHaveLength(0);
    expect(container.querySelectorAll('.reveal-visible').length).toBeGreaterThan(0);
  });
});
