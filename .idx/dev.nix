{ pkgs, ... }: {
  packages = [
    pkgs.nodejs_20
    pkgs.nmap
    pkgs.nuclei
    pkgs.subfinder
    pkgs.ffuf
    pkgs.gau
    pkgs.nikto
  ];
  idx = {
    workspace = {
      # Runs when a workspace is first created
      onCreate = {
        npm-install = "npm install";
      };
      # Runs every time the workspace is (re)started
      onStart = {
        start-server = "node server.js";
      };
    };
    previews = {
      enable = true;
      previews = {
        web = {
          command = ["node" "server.js"];
          manager = "web";
        };
      };
    };
  };
}
