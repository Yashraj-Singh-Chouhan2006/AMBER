import { fireEvent, render, screen } from '@testing-library/react';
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
  it('renders the hero headline, 4 numbered capability strips, and project creators', () => {
    renderLandingPage();

    expect(
      screen.getByRole('heading', { level: 1, name: /Orbital Thermal/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/AI-Powered Real-Time Multi-Source Fire Detection & Early Warning System/i),
    ).toBeInTheDocument();

    for (const label of [
      'NASA FIRMS',
      'YOLO11s ONNX',
      'Spatial-Temporal',
      'Operator Audit',
    ]) {
      expect(screen.getAllByText(new RegExp(label, 'i')).length).toBeGreaterThan(0);
    }

    expect(
      screen.getByText(/Evidence-First/i),
    ).toBeInTheDocument();

    expect(screen.getByText('Yashraj Singh Chouhan')).toBeInTheDocument();
    expect(screen.getByText('0818CL241231')).toBeInTheDocument();
    expect(screen.getByText('Yashwin Sisodiya')).toBeInTheDocument();
    expect(screen.getByText('0818CL241232')).toBeInTheDocument();
    expect(screen.getByText('Tanishk Varma')).toBeInTheDocument();
    expect(screen.getByText('0818CL241206')).toBeInTheDocument();
  });

  it('toggles between Stage 1 and Stage 2 and triggers dashboard navigation callbacks', () => {
    const { onLaunchDashboard, onOpenDashboardPage } = renderLandingPage();

    const stageOne = document.getElementById('amber-stage-one');
    const stageTwo = document.getElementById('amber-stage-two');
    expect(stageOne).toHaveAttribute('aria-hidden', 'false');
    expect(stageTwo).toHaveAttribute('aria-hidden', 'true');

    fireEvent.click(screen.getByRole('button', { name: /Project & Creators/i }));
    expect(stageOne).toHaveAttribute('aria-hidden', 'true');
    expect(stageTwo).toHaveAttribute('aria-hidden', 'false');

    fireEvent.click(screen.getByRole('button', { name: /Back to Overview/i }));
    expect(stageOne).toHaveAttribute('aria-hidden', 'false');

    fireEvent.click(screen.getByRole('button', { name: /01.*NASA FIRMS/i }));
    expect(onOpenDashboardPage).toHaveBeenCalledWith('satellite');

    fireEvent.click(screen.getByRole('button', { name: /Launch Dashboard/i }));
    expect(onLaunchDashboard).toHaveBeenCalledTimes(1);
  });
});
