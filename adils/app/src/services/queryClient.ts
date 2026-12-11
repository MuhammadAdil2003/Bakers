import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1, // Retry failed queries once before showing error
      refetchOnWindowFocus: false, // Turn off refetching on window focus for mobile performance
      staleTime: 1000 * 60 * 5, // Data is fresh for 5 minutes
      gcTime: 1000 * 60 * 30, // Keep in garbage collector cache for 30 minutes
    },
    mutations: {
      onError: (error) => {
        console.error('Mutation failed:', error);
      },
    },
  },
});
