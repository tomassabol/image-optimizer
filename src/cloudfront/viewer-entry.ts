import { handleViewerRequest } from "./viewer-request";

// The CDK construct declares this variable before executing the bundle.
declare let bundledViewerHandler: typeof handleViewerRequest;

bundledViewerHandler = handleViewerRequest;
