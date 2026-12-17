import React from 'react';
import {
  render,
  fireEvent,
  waitFor,
  screen,
  act,
} from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Provider } from 'react-redux';
import { IntlProvider } from 'react-intl';
import { createContent } from '@plone/volto/actions/content/content';
import describeImage from './customizations/components/manage/Blocks/Image/webhookDescription';
import DropZoneContent from './customizations/components/manage/Contents/DropZoneContent';
import ContentsUploadModal from './customizations/components/manage/Contents/ContentsUploadModal';

vi.mock('@loadable/component', () => ({
  default: () => {
    const MockDropzone = ({ onDrop, children }) => (
      <div data-testid="mock-dropzone">
        {children({
          getRootProps: (props = {}) => props,
          getInputProps: (props = {}) => ({
            ...props,
            'data-testid': 'dropzone-input',
            onChange: (e) => onDrop(Array.from(e.target.files || [])),
          }),
        })}
      </div>
    );
    return MockDropzone;
  },
}));

vi.mock('promise-file-reader', () => ({
  readAsDataURL: vi.fn((file) => {
    const mime = file.type || 'application/octet-stream';
    const base64 = btoa(`content-of-${file.name}`);
    return Promise.resolve(`data:${mime};base64,${base64}`);
  }),
}));

vi.mock('@plone/volto/helpers/FormValidation/FormValidation', () => ({
  validateFileUploadSize: vi.fn(() => true),
}));

vi.mock('@plone/volto/actions/content/content', () => ({
  createContent: vi.fn((url, content, subrequest) => ({
    type: 'CREATE_CONTENT',
    url,
    content,
    subrequest,
  })),
}));

vi.mock('@plone/volto/components/theme/Icon/Icon', () => ({
  default: ({ onClick, name }) => (
    <button type="button" onClick={onClick} data-testid={`icon-${name}`}>
      icon
    </button>
  ),
}));

vi.mock('@plone/volto/components/theme/Image/Image', () => ({
  default: ({ src, alt = '' }) => <img src={src} alt={alt} />,
}));

vi.mock(
  '@plone/volto/components/theme/FormattedDate/FormattedRelativeDate',
  () => ({
    default: ({ date }) => <span>{String(date)}</span>,
  }),
);

function makeStore(initialState) {
  let state = initialState;
  const listeners = new Set();
  const dispatched = [];
  const store = {
    getState: () => state,
    dispatch: (action) => {
      dispatched.push(action);
      if (action.type === 'SET_TEST_STATE') {
        state = { ...state, ...action.patch };
        listeners.forEach((l) => l());
      }
      return action;
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispatched,
  };
  return store;
}

function renderWithProviders(ui, store) {
  return render(
    <Provider store={store}>
      <IntlProvider locale="en" messages={{}}>
        {ui}
      </IntlProvider>
    </Provider>,
  );
}

describe('volto-yc-alt-text Contents uploads', () => {
  let processImageSpy;

  beforeEach(() => {
    vi.clearAllMocks();
    processImageSpy = vi
      .spyOn(describeImage.prototype, 'processImage')
      .mockResolvedValue({
        title: 'AI Generated Title',
        description: 'AI generated detailed alt description',
      });
  });

  afterEach(() => {
    processImageSpy.mockRestore();
  });

  describe('DropZoneContent', () => {
    it('calls processImage for dropped images and dispatches createContent with AI title and description', async () => {
      const store = makeStore({
        content: {
          subrequests: {},
          uploadedFiles: 0,
        },
        navroot: {
          data: {
            navroot: {
              title: 'York College',
            },
          },
        },
      });
      const onOk = vi.fn();
      const onCancel = vi.fn();

      const { container } = renderWithProviders(
        <DropZoneContent pathname="/news" onOk={onOk} onCancel={onCancel}>
          <div>Folder Contents</div>
        </DropZoneContent>,
        store,
      );

      const dropzone = container.querySelector('.contents-dropzone');
      const imageFile = new File(['img-bytes'], 'campus.png', {
        type: 'image/png',
      });

      await act(async () => {
        fireEvent.drop(dropzone, {
          dataTransfer: {
            types: ['Files'],
            files: [imageFile],
          },
        });
      });

      const uploadBtn = await screen.findByLabelText('Upload 1 file');
      await act(async () => {
        fireEvent.click(uploadBtn);
      });

      await waitFor(() => {
        expect(processImageSpy).toHaveBeenCalledTimes(1);
        expect(processImageSpy).toHaveBeenCalledWith(imageFile, 'York College');
        expect(createContent).toHaveBeenCalledTimes(1);
      });

      expect(createContent).toHaveBeenCalledWith(
        '/news',
        [
          {
            '@type': 'Image',
            title: 'AI Generated Title',
            description: 'AI generated detailed alt description',
            image: {
              data: btoa('content-of-campus.png'),
              encoding: 'base64',
              'content-type': 'image/png',
              filename: 'campus.png',
            },
          },
        ],
        'batch-upload',
      );
      expect(onOk).not.toHaveBeenCalled();
    });

    it('does not call processImage for non-image files and omits description', async () => {
      const store = makeStore({
        content: {
          subrequests: {},
          uploadedFiles: 0,
        },
        navroot: {
          data: {
            navroot: {
              title: 'York College',
            },
          },
        },
      });

      const { container } = renderWithProviders(
        <DropZoneContent pathname="/docs" onOk={vi.fn()} onCancel={vi.fn()}>
          <div>Folder Contents</div>
        </DropZoneContent>,
        store,
      );

      const dropzone = container.querySelector('.contents-dropzone');
      const pdfFile = new File(['pdf-bytes'], 'syllabus.pdf', {
        type: 'application/pdf',
      });

      await act(async () => {
        fireEvent.drop(dropzone, {
          dataTransfer: {
            types: ['Files'],
            files: [pdfFile],
          },
        });
      });

      const uploadBtn = await screen.findByLabelText('Upload 1 file');
      await act(async () => {
        fireEvent.click(uploadBtn);
      });

      await waitFor(() => {
        expect(createContent).toHaveBeenCalledTimes(1);
      });

      expect(processImageSpy).not.toHaveBeenCalled();
      expect(createContent).toHaveBeenCalledWith(
        '/docs',
        [
          {
            '@type': 'File',
            title: 'syllabus.pdf',
            file: {
              data: btoa('content-of-syllabus.pdf'),
              encoding: 'base64',
              'content-type': 'application/pdf',
              filename: 'syllabus.pdf',
            },
          },
        ],
        'batch-upload',
      );
    });

    it('keeps modal open until its own upload finishes and ignores unrelated batch-upload transitions', async () => {
      const store = makeStore({
        content: {
          subrequests: {},
          uploadedFiles: 0,
        },
        navroot: {
          data: {
            navroot: {
              title: 'York College',
            },
          },
        },
      });
      const onOk = vi.fn();

      const { container } = renderWithProviders(
        <DropZoneContent pathname="/news" onOk={onOk} onCancel={vi.fn()}>
          <div>Folder Contents</div>
        </DropZoneContent>,
        store,
      );

      // Unrelated batch-upload transition while DropZoneContent is not uploading
      act(() => {
        store.dispatch({
          type: 'SET_TEST_STATE',
          patch: {
            content: {
              subrequests: { 'batch-upload': { loading: true, loaded: false } },
              uploadedFiles: 0,
            },
          },
        });
      });
      act(() => {
        store.dispatch({
          type: 'SET_TEST_STATE',
          patch: {
            content: {
              subrequests: { 'batch-upload': { loading: false, loaded: true } },
              uploadedFiles: 1,
            },
          },
        });
      });
      expect(onOk).not.toHaveBeenCalled();

      // Now drop and submit a file via DropZoneContent
      const dropzone = container.querySelector('.contents-dropzone');
      const imageFile = new File(['img'], 'photo.jpg', { type: 'image/jpeg' });

      await act(async () => {
        fireEvent.drop(dropzone, {
          dataTransfer: {
            types: ['Files'],
            files: [imageFile],
          },
        });
      });

      const uploadBtn = await screen.findByLabelText('Upload 1 file');
      await act(async () => {
        fireEvent.click(uploadBtn);
      });

      await waitFor(() => {
        expect(createContent).toHaveBeenCalledTimes(1);
      });

      // Modal remains open while request is loading
      act(() => {
        store.dispatch({
          type: 'SET_TEST_STATE',
          patch: {
            content: {
              subrequests: { 'batch-upload': { loading: true, loaded: false } },
              uploadedFiles: 0,
            },
          },
        });
      });
      expect(screen.getByText('Upload Files (1)')).toBeInTheDocument();
      expect(onOk).not.toHaveBeenCalled();

      // Completing upload closes modal and calls onOk
      act(() => {
        store.dispatch({
          type: 'SET_TEST_STATE',
          patch: {
            content: {
              subrequests: { 'batch-upload': { loading: false, loaded: true } },
              uploadedFiles: 1,
            },
          },
        });
      });

      await waitFor(() => {
        expect(onOk).toHaveBeenCalledTimes(1);
      });
      expect(screen.queryByText('Upload Files (1)')).not.toBeInTheDocument();
    });

    it('shows generating-description loader and disables upload button while processImage is pending', async () => {
      let resolveProcessImage;
      processImageSpy.mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveProcessImage = resolve;
          }),
      );

      const store = makeStore({
        content: {
          subrequests: {},
          uploadedFiles: 0,
        },
        navroot: {
          data: {
            navroot: {
              title: 'York College',
            },
          },
        },
      });
      const onOk = vi.fn();

      const { container } = renderWithProviders(
        <DropZoneContent pathname="/news" onOk={onOk} onCancel={vi.fn()}>
          <div>Folder Contents</div>
        </DropZoneContent>,
        store,
      );

      const dropzone = container.querySelector('.contents-dropzone');
      const imageFile = new File(['img-bytes'], 'pending.png', {
        type: 'image/png',
      });

      await act(async () => {
        fireEvent.drop(dropzone, {
          dataTransfer: {
            types: ['Files'],
            files: [imageFile],
          },
        });
      });

      const uploadBtn = await screen.findByLabelText('Upload 1 file');
      await act(async () => {
        fireEvent.click(uploadBtn);
      });

      expect(
        screen.getByText('Uploading files or Generating description'),
      ).toBeInTheDocument();
      expect(uploadBtn).toBeDisabled();
      expect(createContent).not.toHaveBeenCalled();

      await act(async () => {
        resolveProcessImage({
          title: 'Deferred AI Title',
          description: 'Deferred AI description',
        });
      });

      await waitFor(() => {
        expect(createContent).toHaveBeenCalledTimes(1);
      });

      expect(createContent).toHaveBeenCalledWith(
        '/news',
        [
          {
            '@type': 'Image',
            title: 'Deferred AI Title',
            description: 'Deferred AI description',
            image: {
              data: btoa('content-of-pending.png'),
              encoding: 'base64',
              'content-type': 'image/png',
              filename: 'pending.png',
            },
          },
        ],
        'batch-upload',
      );

      act(() => {
        store.dispatch({
          type: 'SET_TEST_STATE',
          patch: {
            content: {
              subrequests: { 'batch-upload': { loading: true, loaded: false } },
              uploadedFiles: 0,
            },
          },
        });
      });
      act(() => {
        store.dispatch({
          type: 'SET_TEST_STATE',
          patch: {
            content: {
              subrequests: { 'batch-upload': { loading: false, loaded: true } },
              uploadedFiles: 1,
            },
          },
        });
      });

      await waitFor(() => {
        expect(onOk).toHaveBeenCalledTimes(1);
      });
      expect(screen.queryByText('Upload Files (1)')).not.toBeInTheDocument();
    });
  });

  describe('ContentsUploadModal', () => {
    it('calls processImage for images and createContent with AI title/description, and skips AI for non-images', async () => {
      const store = makeStore({
        content: {
          subrequests: {},
          uploadedFiles: 0,
        },
        navroot: {
          data: {
            navroot: {
              title: 'York College',
            },
          },
        },
      });
      const onOk = vi.fn();

      renderWithProviders(
        <ContentsUploadModal
          pathname="/media"
          open={true}
          onOk={onOk}
          onCancel={vi.fn()}
        />,
        store,
      );

      const imageFile = new File(['img-bytes'], 'event.jpg', {
        type: 'image/jpeg',
      });
      const pdfFile = new File(['pdf-bytes'], 'flyer.pdf', {
        type: 'application/pdf',
      });

      const input = screen.getByTestId('dropzone-input');
      await act(async () => {
        fireEvent.change(input, {
          target: { files: [imageFile, pdfFile] },
        });
      });

      const uploadBtn = await screen.findByLabelText('Upload 2 files');
      await act(async () => {
        fireEvent.click(uploadBtn);
      });

      await waitFor(() => {
        expect(processImageSpy).toHaveBeenCalledTimes(1);
        expect(processImageSpy).toHaveBeenCalledWith(imageFile, 'York College');
        expect(createContent).toHaveBeenCalledTimes(1);
      });

      expect(createContent).toHaveBeenCalledWith(
        '/media',
        [
          {
            '@type': 'Image',
            title: 'AI Generated Title',
            description: 'AI generated detailed alt description',
            image: {
              data: btoa('content-of-event.jpg'),
              encoding: 'base64',
              'content-type': 'image/jpeg',
              filename: 'event.jpg',
            },
          },
          {
            '@type': 'File',
            title: 'flyer.pdf',
            file: {
              data: btoa('content-of-flyer.pdf'),
              encoding: 'base64',
              'content-type': 'application/pdf',
              filename: 'flyer.pdf',
            },
          },
        ],
        'batch-upload',
      );

      act(() => {
        store.dispatch({
          type: 'SET_TEST_STATE',
          patch: {
            content: {
              subrequests: { 'batch-upload': { loading: true, loaded: false } },
              uploadedFiles: 1,
            },
          },
        });
      });
      act(() => {
        store.dispatch({
          type: 'SET_TEST_STATE',
          patch: {
            content: {
              subrequests: { 'batch-upload': { loading: false, loaded: true } },
              uploadedFiles: 2,
            },
          },
        });
      });

      await waitFor(() => {
        expect(onOk).toHaveBeenCalledTimes(1);
      });
    });
  });
});
