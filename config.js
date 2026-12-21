// Optional settings for this storymap.
// The maps work offline from the files in data/. To add a zoomable online basemap
// (sharper when tours zoom in to villages), uncomment one block below. It only works
// where the page may load tiles from that server.
window.STORY_CONFIG = {
  // Where reader responses are sent: the Web app URL of the Google Apps Script in
  // google-sheets/ (see google-sheets/SETUP.md). Leave it empty to keep answers on the
  // reader's own device only.
  responsesEndpoint: "",

  // tiles: {
  //   url: "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg",
  //   attribution: "Sentinel-2 cloudless 2016 by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016), CC BY 4.0",
  //   maxzoom: 15
  // }
};
