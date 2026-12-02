import React from 'react';
import { AlertCircle, RotateCcw, Home } from 'lucide-react';

/**
 * Resilient React ErrorBoundary so a runtime error or failed lazy chunk load
 * inside any tab NEVER collapses the app into a blank white screen.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '', isChunkError: false };
  }

  static getDerivedStateFromError(error) {
    const rawMsg = String(error?.message || error || '');
    const isChunkError =
      /ChunkLoadError|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(
        rawMsg
      );
    return {
      hasError: true,
      errorMessage: rawMsg,
      isChunkError,
    };
  }

  componentDidCatch(error, errorInfo) {
    try {
      console.error('[Thamie Study ErrorBoundary]', error, errorInfo?.componentStack || '');
    } catch {
      // ignore console issues
    }
  }

  componentDidUpdate(prevProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: '', isChunkError: false });
    }
  }

  handleRetry = () => {
    if (this.state.isChunkError && typeof window !== 'undefined') {
      window.location.reload();
      return;
    }
    this.setState({ hasError: false, errorMessage: '', isChunkError: false });
  };

  handleGoHome = () => {
    this.setState({ hasError: false, errorMessage: '', isChunkError: false });
    if (typeof this.props.onBackHome === 'function') {
      this.props.onBackHome();
    } else if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { fullScreen = false } = this.props;
    const containerClass = fullScreen
      ? 'min-h-[100dvh] flex items-center justify-center p-4 bg-[#FBF9F5]'
      : 'w-[calc(100%-24px)] sm:w-full max-w-xl mx-auto py-8 sm:py-12 px-2';

    return (
      <div className={containerClass} role="alert">
        <div className="card-pastel w-full p-6 sm:p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-400/35 text-rose-600 dark:text-rose-300 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" strokeWidth={1.75} />
          </div>

          <div className="space-y-1.5">
            <h2 className="font-display font-bold text-lg sm:text-xl text-[#5C4033]">
              {this.state.isChunkError
                ? 'Phiên bản giao diện vừa được cập nhật'
                : 'Ối! Phần nội dung này gặp trục trặc nhỏ'}
            </h2>
            <p className="text-xs sm:text-sm font-medium text-[#7D5D4E] leading-relaxed max-w-md mx-auto">
              {this.state.isChunkError
                ? 'Nhấn nút tải lại bên dưới để đồng bộ bản mới nhất nhé — dữ liệu học tập của bạn vẫn được giữ nguyên.'
                : 'Đừng lo, dữ liệu học tập của bạn vẫn an toàn. Bạn có thể thử tải lại mục này hoặc quay lại trang Làm bài nhanh.'}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleRetry}
              className="btn-primary-cta min-h-[44px] px-5 py-2.5 text-xs sm:text-sm w-full sm:w-auto"
            >
              <RotateCcw className="w-4 h-4" strokeWidth={1.75} />
              <span>{this.state.isChunkError ? 'Tải lại trang' : 'Thử tải lại'}</span>
            </button>

            {typeof this.props.onBackHome === 'function' && (
              <button
                type="button"
                onClick={this.handleGoHome}
                className="btn-cream min-h-[44px] px-5 py-2.5 text-xs sm:text-sm w-full sm:w-auto"
              >
                <Home className="w-4 h-4" strokeWidth={1.75} />
                <span>Quay lại Làm bài nhanh</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}
