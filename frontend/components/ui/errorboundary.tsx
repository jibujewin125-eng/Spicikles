'use client';
import { Component, ReactNode } from "react";
import { Button } from "./button";
import { StatusScreen } from "./StatusScreen";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  sectionName?: string;
}

interface State {
  hasError: boolean;
  error?: Error;
}

export default class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;

      return (
        <div className="flex min-h-[400px] items-center justify-center px-4 py-8 sm:px-6">
          <StatusScreen
            panel
            kind="error"
            title="This section didn't load"
            description="Try again. If it keeps happening, reload the page."
            primaryAction={
              <Button
                type="button"
                size="sm"
                onClick={() =>
                  this.setState({ hasError: false, error: undefined })
                }
              >
                Try again
              </Button>
            }
          />
        </div>
      );
    }

    return this.props.children;
  }
}

export class SectionErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;

      return (
        <div className="flex items-center justify-center py-8">
          <StatusScreen
            panel
            kind="error"
            title={`${this.props.sectionName || "This section"} didn't load`}
            description="Try again. The rest of the page is still available."
            primaryAction={
              <Button
                type="button"
                size="sm"
                onClick={() =>
                  this.setState({ hasError: false, error: undefined })
                }
              >
                Try again
              </Button>
            }
          />
        </div>
      );
    }

    return this.props.children;
  }
}
